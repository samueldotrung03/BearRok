# Agent system

Owner: A. Status: partly built. Section 9 says what exists.

The backend's job is to make the README true: Grok agents that run on their own, hand each student opportunities, adapt to what the student saves, likes and dislikes, build a roadmap, and manage applications. It is a multi-agent system: one master agent, several search managers working in parallel, and a fleet of worker agents. This document covers the agents, the data they share, the API the dashboard needs, and the order to build it in.

## 1. The run loop

One **run** is one pass of the whole agent system for one student. Runs start automatically.

```
   TRIGGER  (profile changed · enough new feedback · schedule · student request)
                                 |
                            MASTER AGENT
            reads profile, background, memory -> student brief
            decides how many search managers each category gets
                                 |
      +--------------+-----------+-----------+----------------+
      |              |                       |                |
   SEARCH         SEARCH                  SEARCH           SEARCH
   MANAGER 1      MANAGER 2               MANAGER 3        MANAGER 4
      +--------------+-----------+-----------+----------------+
                                 |
                          WORKER FLEET
        scouts  ->  extractors  ->  application readers
        (dozens of small Grok jobs running in parallel)
                                 |
                        VALIDATION AGENTS
             one per result, checks it against the brief
                                 |
                      PRESENTATION MANAGER
          scores the feed, writes reasons, updates the roadmap
                                 |
              feed · roadmap · applications · agent log
                                 |
          student saves / likes / dislikes -> MEMORY -> next run
```

Every agent is one Grok call with a fixed role, a JSON input and a JSON-schema output. Only workers and validators get the web search tool. Each agent writes to an activity log as it starts and finishes, which is what the dashboard's Agents page shows.

## 2. The agents

| Agent | How many per run | Input | Output |
|---|---|---|---|
| **Master** | 1 | Profile, background, memory summary, what changed since the last run | **Student brief:** goals, hard criteria (year, location, dates, eligibility), preferences, things to avoid. **Manager assignments:** which category and slice each search manager covers, and its share of the run budget |
| **Search manager** | Several, in parallel (4 slots to start) | Student brief and its own assignment, including what the other managers cover | **Jobs** for the fleet, then a merged set of candidates for its slice. Asks for more workers if results are thin |
| **Worker: scout** | Many | One search job | Leads: a title and a link |
| **Worker: extractor** | One per lead | One link | Details from the official page: organizer, type, eligibility, format, location, deadline, start time, preview image, with a quote and URL for each fact |
| **Worker: application reader** | One per kept opportunity | One application page | Prompts, required materials, deadline, each with its source quote |
| **Validator** | One per candidate, capped | One candidate and the student brief | **Verdict:** keep or reject with a reason, a corrected record, a fit score from 0 to 1, and which criteria it meets or misses |
| **Presentation manager** | 1 | Validated records, brief, memory | **Feed entries:** the "why you're seeing this" line and tags per card. **Roadmap changes:** steps to add, link or re-order |

Two more agents run on demand, not in every run:

| Agent | When | Output |
|---|---|---|
| **Career discovery** | A student types a career, or asks for more on one part of its guide | A four-part guide; see "Skills" below |
| **Roadmap builder** | Student sets or changes a goal | Phases and dated steps; steps link to validated opportunities when one fits |

### Custom notes come first

On the profile page the student can write custom notes: files with a title and free text. They are the highest-priority input in the whole system, above ticked fields, restrictions and reaction history.

- **Master agent:** reads the notes before the rest of the profile. What they ask for leads the brief, what they rule out goes into the things to avoid, and the notes are carried in the brief word for word (`brief.notes`) so no later agent works from a summary.
- **Search managers, validation agents, presentation manager:** each is told the notes override every other line of the brief. Validation checks them before any other criterion.
- **Feed ranking (`scoring.ts`):** a result a note rules out never reaches the feed, including results found before the note was written. A result a note asks for gets a boost larger than any swing from likes and dislikes, and its card says "Your notes ask for this".
- **Without Grok**, the simulated agents read notes by simple wording rules (`noteSignals`): words after "no", "not", "avoid", "skip", "don't show" or "already applied to" are ruled out, a capitalised name is ruled out as a name, and the remaining meaningful words are what is asked for. Live Grok reads the notes as written.

### Model tiers

Each level runs on a model matched to its job. The master, the managers and the validators run on the normal tier. The fleet is many small jobs, so it gets the cheapest, which is where most of the calls and most of the cost are.

| Level | Model tier | Default (`backend/.env` to change) |
|---|---|---|
| Master agent | Normal | `XAI_MODEL_NORMAL`, `grok-4.5` |
| Search managers | Normal | `XAI_MODEL_NORMAL` |
| Worker fleet (scouts, readers, application readers) | Low | `XAI_MODEL_LOW`, `grok-4.3` |
| Validation agents | Normal | `XAI_MODEL_NORMAL` |
| Presentation manager | Normal | `XAI_MODEL_NORMAL` |

The default names come from xAI's model list and are not yet tested: each one has to support web search together with JSON output on the team's account, which needs checking when the key arrives.

### Two ways to reach Grok

Set `GROK_TRANSPORT` in `backend/.env`. The agents are the same either way; only the piece that sends a prompt and reads the answer changes. Any other value, including the old `claude` setting, is not a transport: the backend warns once and uses `api`. With no `XAI_API_KEY` that means simulated agents. Set `GROK_TRANSPORT=cli` to use the Grok Build CLI. `npm test` stays on the simulated agents and does not call Grok. `npm run grok:check` is the opt-in live call.

| | `api` (default) | `cli` |
|---|---|---|
| How | The xAI API over HTTPS (`src/grok.ts`) | The Grok Build CLI on this machine, `grok -p` (`src/grokCli.ts`) |
| Paid by | API credits, per call, `XAI_API_KEY` | The Grok subscription of whoever ran `grok login` |
| Good for | A deployed app with many students | Building and demoing on one laptop |
| Structured answers | Enforced by the API with a JSON schema | Asked for in the prompt, checked on return, one retry |
| Model tiers | `XAI_MODEL_*` | `GROK_CLI_MODEL_*`, otherwise the CLI's default for every level |
| At once | 8 worker calls | 3 CLI processes (`GROK_CLI_CONCURRENCY`) |

There is a third value, `claude`, which is **temporary and for testing only**: it runs the same agents on Claude through the Claude Code CLI so the live chain can be exercised before Grok access exists. See [`SWAP_TO_GROK.md`](SWAP_TO_GROK.md).

Cautions for `cli`:

- Grok Build is a coding agent that can read files and run commands. Each call runs in an empty temporary folder. A headless call cannot ask for permission, so a page open (`web_fetch`) is cancelled unless it is allowed by name. The client passes `--allow WebSearch` and `--allow WebFetch` and does not pass `--always-approve` unless `GROK_CLI_ALWAYS_APPROVE=1`. That flag approves every tool, including shell and files, so leave it off. Set `AGENT_DEBUG=1` to append each prompt and the raw CLI stdout to a `bearok-agent-debug.jsonl` file in the system temp directory.
- Every student's agents run on one person's subscription and its limits.
- Whether xAI's terms allow running an app this way has not been checked.
- The CLI has been run headless for career-guide research and for scout searches. It returned JSON, and web search returned leads. A feed of kept cards was not finished in that check: a job budget of 6 was spent on scouts, so the readers never ran, and a later budget of 24 still kept no cards.

### Search managers scale to what the student wants

Search managers are not fixed one per category. Every run has the same number of manager slots, and the master decides how to fill them.

The categories are internships, events and networking, clubs and communities, and programs (research, scholarships, competitions).

- **Student wants everything:** one manager per category.
- **Student wants only some categories:** the unused slots go to the categories they do want. Nothing is spent searching for types the student does not care about.
- **Student wants one category:** every slot becomes a manager for that category, each covering a different slice of it.

Example: a student wants internships but not events. The master launches four internship search managers and no events manager.

```
                          MASTER AGENT
               "this student wants internships only"
                               |
     +--------------+----------+----------+--------------+
     |              |                     |              |
 INTERNSHIP     INTERNSHIP           INTERNSHIP      INTERNSHIP
 MGR 1          MGR 2                MGR 3           MGR 4
 by field:      by employer type:    by location:    by source:
 software, data startups, big tech   near campus,    career pages,
                                     remote          program lists
     +--------------+----------+----------+--------------+
                               |
                         WORKER FLEET
```

The master splits a category along whichever lines fit the profile: field or role, employer type, location, or source. A student who wants two categories gets a mixed split, for example three internship managers and one clubs manager, following how much they engage with each.

The master reads the wanted categories from the types selected in the profile, from a typed request such as "internships only", and from memory. A student who keeps disliking events gets fewer event slots on the next run, then none.

Managers on the same category will find some of the same postings. Each assignment says what the other managers cover, and the fleet's shared dedupe (below) stops the same page being read twice.

### How the worker fleet runs

- **Job queue.** Managers do not call workers directly. They put jobs on a shared queue and the fleet pulls from it. One scout's leads fan out into many extractor jobs, so a run can have dozens of workers going.
- **Concurrency cap.** A fixed number of workers run at once (starting value 8), to stay inside Grok's rate limits.
- **Budgets.** Each run has a maximum number of jobs, split across managers by the master. A demo run is capped at about 20 worker jobs so it finishes on stage.
- **Retries.** A failed job is retried once and then reported. One failure never sinks a run.
- **Shared dedupe.** Before an extractor opens a page, the queue checks whether any worker already has that link, including under another manager. Reposts are merged before validation.
- **Activity log.** Every agent records when it starts, what it found, and when it finishes.

### What validation checks

1. **Criteria:** every hard criterion in the brief holds (open to this class year, right location or remote, inside the date window).
2. **Intent:** it is the kind of thing the student is looking for, not just a keyword match.
3. **Real and open:** the official page exists, the deadline has not passed, it is not a repost of something already stored.
4. **Evidence:** dates and deadlines have a quote behind them. Anything unsupported becomes "unknown" instead of a guess.

Rejected candidates are kept with their reason so the log can show the judgment, and so the same lead is not re-checked every run.

## 3. What starts a run

| Trigger | Rule (starting values, to tune) |
|---|---|
| Profile created or edited | Run immediately |
| Feedback | After 5 new save, like or dislike actions, or 1 new goal |
| Schedule | Every few hours per active student; for the demo, a button or a short timer so it happens on stage |
| Student request | A typed request becomes extra input to the master agent |

**Deadlines.** Extractors and the status reviewer follow one set of deadline rules (`DEADLINE_RULE` in `grokBrain.ts`): look across the organizer's site, keep the deadline apart from the start date, take only the current cycle, never work a date out. A kept posting that still has no deadline goes to a deadline finder worker (job kind `deadline`), which searches other public listings of the same opportunity. A date from there is stored with `deadlineSource: 'listing'` and the page and words it was read from; a passed date is not used, and with nothing found the deadline stays unknown. The dashboard does not yet show which source a deadline came from.

**Pictures.** Each kept posting gets a picture from the image finder (`src/agents/images.ts`), best first: the event's or posting's own picture (preview images and structured data on its pages and listings, checked to be large and not a logo), then the organizer's logo (job boards' and event sites' own logos are skipped), then a free, openly licensed stock photo from Openverse with its credit, then an SVG illustration drawn by the agents' low-tier model, labelled as AI-generated and kept only if it is plain drawing. Every picture is fetched once to check it is real and big enough; addresses on the local network are never fetched. Fetching costs no model calls; only drawing does. Stored postings without a picture get one on the next run (up to 30 per run), and one nothing was found for is retried after a day. Checked on the 15 real postings in the development account: 9 own pictures, 5 logos, 1 stock photo.

**Competitions** (2026-11-26). The `hackathon` kind is shown and searched as Competitions: the Agent settings box and the manager on the Agents page say "Competitions", the program managers search for "competitions (hackathons, case, coding, pitch and design competitions)", and the reader is told the kind means any competition. The id stays `hackathon`, so saved settings, memories and cards keep working.

**For You posters** (`src/agents/poster.ts`, since 2026-11-26). Once a card's picture is settled, the presentation manager (normal tier) remakes the card as a portrait, social-media-style poster for the dashboard's For You page only: a hook line, a headline with an accent part, a one-line pitch with highlighted words, up to three stat blocks, up to four chips, a badge, a layout (bold, photo, formal, flyer), a typeface and colours. The card's picture is always part of the poster, sharp: the agent chooses `art`, the part of it to show (for a flyer its illustration, leaving out its printed words; for a flyer that is all words, its most striking texture), and an `arrangement` (picture above, between or below the words, or a photo under them); the dashboard stands a tall picture beside the words instead when that shows it bigger. When the picture is the organizer's own flyer, it is downloaded to a temporary file (`ImageFinder.download`) and the agent reads it and remakes it in portrait: its words, its colours, the typeface closest to its own (`sans`, `grotesk`, `serif`, `bold-serif`, `condensed`, capitals or not) and its chip and button style (`details`: boxed, pill, plain); the file is deleted afterwards. After designing, the chosen part of a flyer is cut out (`ImageFinder.crop`, macOS `sips`) and the agent looks at it again with the whole flyer (`reviewPosterArt`): if it shows printed words, cuts through the subject or is mostly empty, the agent gives a better box, which is checked once more (two rounds at most, about 10 to 14 seconds each on Opus; tried live on the Qoder flyer, where a crop over the printed title was moved to the Campanile and then passed). A poster designed before pictures were part of it (no `arrangement`), or whose flyer part was never checked (`artChecked`), is designed again on load. Feed tab icons: for every card whose picture is not a logo, the presentation agent also draws an icon (`drawIcon`, `ICON_SYSTEM` in poster.ts): one square SVG, a background and one bold symbol of what the opportunity is, no words; drawn in the flyer's colours and graphic style when there is a flyer (it is attached), else in the poster's palette. It is cleaned like the illustrations (`cleanSvg`: no scripts, links, embedded images or styles) and stored as `icon` (a data URL); a failed one is retried after a day, and stored cards get theirs on load. Tried live on Claude Opus with three flyers and one card with no picture, 16 to 21 seconds each. On the card, the dashboard measures the drawn poster: it keeps the words clear of the top row and the caption, steps down (fewer chips, shorter pitch, smaller picture) when anything runs over, and grows the picture, then the headline, when more than a tenth of the column is empty. Claude reads it with the Read tool allowed for that one file only (checked: a request to read /etc/hosts was denied), Codex gets it with `--image`, the xAI API inline; the Grok CLI is not known to read images, so on Grok the poster is designed from the posting alone. `checkPoster` drops every stat, chip or line whose numbers or month names appear in neither the posting nor the flyer's transcript. Stored cards get posters on load (`fillPosters`, after `fillPictures`); a failed one is retried after a day. The simulated agents design none, and the dashboard then builds a poster from the card's facts (`dashboard/src/lib/poster.ts`). Tried live on Claude with four real flyers (Infer-a-thon, Qoder, Caltech, Winter of Code), about 8 seconds each; never run on Codex or Grok.

**Filling the feed.** The feed aims for at least 12 cards the student can still act on (`FEED_MIN`). When a run ends with fewer, the agents start another on their own (trigger `fill`), up to `FEED_FILL_MAX_RUNS` (default 4) in a row; each one skips what earlier runs already found. A failed run is not repeated, and a dislike that leaves the feed short starts one. This is built and tested on the simulated agents.

**Stopping.** `POST /api/students/:id/runs/stop` (`AgentSystem.stop`) stops the run in flight. A run executes inside an AsyncLocalStorage stop signal (`src/agents/stop.ts`): model calls check it before starting and kill their CLI process or abort their request when it fires, the fleet skips queued jobs, and reviews still waiting for a slot never start. Postings already kept stay in the feed; ones read but not decided stay pending and are reviewed first next run. A stopped run has status `stopped`, and no fill run follows it.

One run per student at a time; a trigger that arrives mid-run is queued once. A run has a hard budget (maximum worker jobs, maximum validations, timeout) so scheduled runs cannot drain the Grok allowance.

## 4. Memory and data

**Built (2026-11-19): one memory per student, in two sections, keyed by the account id.**

- *Profile section*: what the student told the app (profile answers, restrictions, custom notes, résumé, reminder and schedule settings). Only the student changes it.
- *Learned section*: what the app wrote on its own: every save, like, dislike, open and apply; every posting found and kept; every posting turned down; every search a scout ran and the leads it gave; the outline of each run; applications.

The agents read both before each search. The master and the search managers are given the searches already run so new ones go elsewhere, known and rejected pages are not read again, and where the two sections disagree the student's wins (notes first). The memory is saved after every change and put back when the student connects, so it survives a restart. Storing happens during the search, posting by posting: the moment a reader brings a posting back it is stored as pending and sent to both validation agents while the other workers keep searching; the moment both keep it, it goes into the feed and the stored memory, and a deadline finder starts on it if it has no deadline. A run that stops part way keeps everything already read: kept postings stay in the feed, and pending ones are reviewed first by the next run. Only a page a reader was still reading is lost. `GET /api/students/:id/memory` shows it. The table below is the original Firestore sketch; what is built stores the two sections as two documents under `students/{id}/memory/`, and runs on Firestore in the real project since 2026-11-19 (the local file is the fallback when no service account is set).

Firestore, one document tree per student.

| Collection | Holds |
|---|---|
| `students/{id}` | Profile and background: name, school, year, major, location, interests, skills, wanted categories, résumé text if provided |
| `students/{id}/interactions` | One document per action: opportunity, action (`save`, `like`, `dislike`, `open`, `apply`, `step_done`), time |
| `students/{id}/memory` | A rolling summary the master agent reads: affinities by type, field and tag, things to avoid, opportunities already shown |
| `students/{id}/feed` | Scored feed entries: opportunity id, score, reason, shown or not |
| `students/{id}/applications` | Status, deadline, prompts, reminder and calendar state |
| `students/{id}/roadmap` | Goal, phases, steps, done flags |
| `opportunities/{id}` | Validated records shared across students, with evidence and last-checked time |
| `runs/{id}`, `runs/{id}/jobs`, `runs/{id}/events` | One run's status and manager assignments, the fleet's job queue, and the activity log |

Interactions are raw and never rewritten. The memory summary is recomputed from them, so the scoring can change without losing history.

## 5. Recommendations

Modeled on the design of X's open-source For You algorithm ([xai-org/x-algorithm](https://github.com/xai-org/x-algorithm)): for each item, estimate how likely the person is to take each action, then combine those estimates with weights, positive for good actions and negative for bad ones.

```
score = 1.0·P(apply) + 0.6·P(save) + 0.4·P(like) + 0.1·P(open) − 1.0·P(dislike)
```

Then, as X does, adjust the list: lower repeated items from the same organizer or type so the feed stays varied, raise items with a near deadline, drop anything already seen or disliked.

Where the probabilities come from, in two steps:

- **First version (hackathon):** computed, not a trained model. Each student has affinities for features of an opportunity (type, field, tags, format, organizer). Every action moves the affinities of that card's features up or down. P(action) is built from the validator's fit score plus those affinities. This is cheap, instant, and visibly reacts to a like or dislike.
- **Later:** replace the computed estimate with a learned one once there is real interaction data. X uses a trained transformer for this; that needs data and time this project does not have yet.

The weights above are starting guesses. This is the X design at small scale, not X's code or model, and the pitch should say so.

Feedback also changes the **search**, not only the order: the memory summary the master agent reads includes what the student keeps liking and disliking, so the next brief asks for more of one and none of the other, and the master moves search manager slots toward the categories the student engages with.

## 6. Application manager

| Part | Plan |
|---|---|
| Statuses | `interested`, `to_apply`, `applying`, `applied`. Set by the student from a card or the application list |
| Prompts and requirements | An application reader from the fleet reads the application page and extracts questions, required materials, and the deadline, each with its source quote. Pages behind a login are marked "sign in on the employer's site to see the questions" |
| Applying in the app | The student drafts answers next to the prompts and the app tracks what is finished. Submitting still happens on the employer's own page, opened from the app |
| Reminders | When a status becomes `to_apply` or `applying`, reminders are created automatically: 7 days, 2 days and the day of the deadline. Removed when it becomes `applied` |
| Google Calendar | Same trigger adds the deadline to the student's calendar. Needs Google sign-in with calendar permission. Fallback that needs no sign-in: an "Add to Google Calendar" link and an `.ics` file per deadline |
| Unknown deadline | No calendar entry is invented. The app asks the student to confirm a date |

## 7. API for the dashboard

Shapes follow `dashboard/src/types.ts` so connecting is a mapping, not a redesign.

| Call | Purpose |
|---|---|
| `GET/PUT /api/students/:id/profile` | Profile; a change triggers a run |
| `GET /api/students/:id/feed` | Ranked cards with reasons |
| `POST /api/students/:id/interactions` | `{ opportunityId, action }`; re-ranks at once and may trigger a run |
| `GET /api/students/:id/career-paths` | Career discovery |
| `GET/PUT /api/students/:id/roadmap` | Roadmap, set goal, mark step done |
| `GET /api/students/:id/applications`, `PUT .../:oppId` | Application list, set status, save drafts |
| `GET /api/students/:id/agents` | Current agent statuses and activity log for the Agents page |
| `POST /api/students/:id/runs` | Start a run by hand (demo button) |

Changes needed to match the dashboard:

- Opportunity types grow from `club`, `event` to also `internship`, `hackathon`, `research`, `scholarship`.
- One flat `deadline` and `startTime` on every card, in place of the nested `club` and `event` objects.
- New card fields: `baseScore` (the validator's fit score), `tags`, `foundAt`, `image`.
- The dashboard has save and dismiss today; it needs like and dislike added (B).

## 8. Build order

The event is Thursday, November 19, and the Grok key arrives around 2 p.m. Everything must also run without the key, on prepared data, so the demo has a fallback.

| Step | What | Result |
|---|---|---|
| 1 | Widen the types to match the dashboard; student profile, interactions and feed in the store; the feed and interactions API | Dashboard can switch from sample data to the backend |
| 2 | Scoring from section 5 and the memory summary | A like or dislike visibly re-orders the feed |
| 3 | The multi-agent run in prepared mode: master with manager assignments, several search managers, the job queue and worker fleet, validators, presentation manager, activity log | Agents page shows a real run; automatic triggers work; an internships-only student gets four internship managers |
| 4 | Live Grok for every agent, tested against the key | One real run end to end, with real internships |
| 5 | Roadmap builder and career discovery | Roadmap and discovery pages are live |
| 6 | Application statuses, reminders, calendar link | Application manager works, without Google sign-in |
| Later | Google Calendar sign-in, drafting answers, scheduled runs for many students, a learned ranking model | |

Steps 1 to 3 need no key and come first. If time runs out, steps 5 and 6 stay on prepared examples and are labeled as such.

## 9. What already exists

**Built (in `src/agents/`, watch it at http://localhost:8787/ after `npm run dev`):** the run loop from section 1 with the master agent, four search manager slots that scale to the student's categories, the worker fleet (job queue, concurrency cap, budgets, one retry, shared dedupe), validation agents, application readers, the presentation manager, memory and the scoring from section 5, automatic runs on profile change, on five reactions and on a timer, and a live event stream. Without a connected model the agents are simulated: the same roles and data flow, with decisions made by rules over an invented catalog (`src/agents/catalog.ts`). The live version of every agent is written (`src/agents/grokBrain.ts`) and talks through whichever harness is connected in Settings (Claude, ChatGPT or Grok), or the xAI API when a key is set.

**Live Grok CLI check (2026-11-25):** `GROK_TRANSPORT=cli npm run grok:check` exited 0 in about 17 seconds. Web search worked with `GROK_CLI_ALWAYS_APPROVE` unset. The script printed Kiroween 2026 at https://kiroween.devpost.com/ and 0 citations. That check is one `grokJson` call, not a full agent-system run, and those fields are what the script printed rather than a verbatim contiguous copy of a page.

**Sign-in with Google or with email and password (backend only):** built on Firebase Authentication, project `bearok-ef3fa`. The frontend signs the student in with either method and sends the Firebase ID token as `Authorization: Bearer <token>` (or `?token=` on the live stream). The backend verifies it and gives that student their own agent system under `/api/students/me/`. `GET /api/auth/config` returns the Firebase settings the frontend needs, and `GET /api/auth/me` returns the signed-in user. No sign-in screen is included. The demo student under `/api/students/demo/` stays open. `GET /api/auth/me` also says which method was used and whether an email address has been verified. It switches on when `FIREBASE_WEB_API_KEY` and `FIREBASE_PROJECT_ID` are set in `backend/.env`.

**Application manager (backend only):** built. `PUT /api/students/:id/applications/:oppId` sets the status (`interested`, `to_apply`, `applying`, `applied`), saves draft answers, or supplies a deadline the posting did not state. `GET .../applications` lists them, soonest deadline first, with the prompts and materials the application readers collected. Marking `to_apply` or `applying` creates reminders on its own (a week before, two days before, the day of) and an "Add to Google Calendar" link. If the request carries the student's Google access token in `X-Google-Access-Token` (the frontend gets it at Google sign-in by asking for the `calendar.events` permission), the deadline is put on their Google Calendar as an all-day event with the same three reminders, and removed again when the status becomes `applied`. The token is used for that call and not stored. A posting with no deadline gets no reminder and is flagged `needsDeadline`. The Google Calendar call is tested against a stand-in, not yet against a real account. Reminders are data for the frontend to show; nothing sends an email or notification.

**Background (résumé and experience):** `PUT /api/students/me/resume` takes a PDF or text file (5 MB at most), keeps it in memory and reads its text (`src/resume.ts`); `GET` returns the file and `DELETE` removes it. The demo student cannot have one, since it is shared. Experience entries and links arrive with the profile (`preferences.experience`). The master agent gets both as background: they add areas to search behind what the student asked for, never ahead of it, and never ahead of custom notes.

**Roadmap builder:** built. `src/roadmap.ts` is wired in `server.ts` as `cached(writeRoadmap)` and served at `POST /api/students/:id/roadmap`. With no model connected the route answers 503 and the dashboard draws its own rule-built draft.

**Career discovery:** built. `CareerGuides` (`src/careers/guide.ts`) is constructed in `server.ts` and mounted on the API. Guides persist to `careerGuidesFile`, and parts a restart cut off are picked up again (`careers.resume()`).

**Persistence:** built. `server.ts` opens `FirestoreStore` when `FIREBASE_SERVICE_ACCOUNT` is set, `UserFirestore` for a signed-in laptop (`STUDENT_STORE=account` and no service account), and `LocalStore` otherwise. Student memory is saved after every change and restored when the student connects, so it survives a restart. Guests on a laptop without a service account stay in the local file.

**Dashboard connection:** built. The dashboard reads the backend; the Agents page draws the live run through `fromLive.ts`.

**History — earlier prototype, still present:** In `backend/` today: one coordinator, two Grok search workers (clubs and events), deterministic validation (merging reposts, dropping unsupported dates, date and link checks), a Grok verify pass, a Firestore store and a local-file store, an HTTP API driven by a typed request, and tests. Reused as is: the Grok client, the stores, the evidence rules, the deterministic validation, the prepared/live split. The coordinator became the master agent. The two search workers became scouts and extractors. The verify pass became the validation agent. Added since: the search managers and their assignment by the master, the job queue and fleet, the presentation manager, memory, scoring, triggers, the activity log, roadmap, career discovery, and applications.

## 10. Risks and open decisions

- **Time and cost per run.** A fleet means many Grok calls: a full run could be 30 to 60, most of them with web search, and take a few minutes. Rate limits are unknown until the account arrives; the concurrency cap is the control. The feed must show stored results instantly and update when the run finishes.
- **Sites that block reading.** LinkedIn and Handshake need a login. Workers will favor employer career pages and public listings.
- **Grok access is unconfirmed.** If the account has no API key or no search tool, the agents run on prepared data and the pitch says so.
- **Google Calendar.** Full automatic sync needs Google sign-in and an approved permission screen. Decide whether the calendar link fallback is enough for the demo.
- **Sign-in.** Decide between one demo student and real accounts. One demo student is assumed above.
- **Cover images.** The dashboard wants a photo per card. Posting preview images are often missing; a fallback per type is needed.

## Roadmap writer

`src/roadmap.ts`, served at `POST /api/students/:id/roadmap`. It is one call, not a run of the agent tree: the normal tier with web search. The request carries the student's profile, notes and restrictions, either a career goal or one posting with the application's status, and any paths the app already holds. The answer is a fit check (what the profile shows and what is missing), three to five phases of steps each marked as coming from the posting, a gap, what people did, or after applying, real resource links, and short accounts of how people got in. The prompt keeps the same rules as the agents: notes first, restrictions as rules, no guessed facts. For a posting already applied to it writes what to do while waiting instead of how to apply. Answers are kept in memory per distinct request. With no model connected the route answers 503 and the dashboard draws its own rule-built draft. It has run once on the Claude test path and never on Grok.

When a career request carries `chosen` (the options the student picked on the dashboard's board), the roadmap is built from exactly those: one phase per category, one step per pick with `actions` (things to do, in order), and `more` on each phase (further recommendations in that category). For a posting it also searches the web and X for the organizer's selection process and returns the stages it can source in `process` (empty when it found none; it is told not to guess them). `npm run roadmap:check` writes one roadmap of each form for an invented student and checks the shape the dashboard draws.

## Skills

One agent system runs more than one kind of request. Each kind has a **skill**: the instructions for every agent level that works on it. The master's first decision on a request is which skill it belongs to (`routeRequest` in `src/agents/skills/index.ts`), and the agents on that request read only that skill's instructions, so the rules for finding postings never reach a career guide and the other way round.

| Skill | Handles | Instructions |
|---|---|---|
| Opportunity search | Runs that fill one student's feed | `src/agents/grokBrain.ts`, `src/agents/simBrain.ts` |
| Career discovery | A career guide, and "Add more" on one part of one | `src/agents/skills/careerDiscovery.ts` |

**Career discovery levels.** Same tier rule as the opportunity search: master, validators and presentation on the normal tier, researchers on the low tier.

| Level | First search | "Add more" on one part |
|---|---|---|
| Master | Names the career and gives each part an angle | Reads what the student asked, with their profile and notes (notes first) and their earlier asks; writes the part's focus, or routes a request for postings to the opportunity search |
| Managers (one per part, no model call) | Write the researcher's job from the angle; for how to start, list the interview formats to prepare for | The same, from the focus, with what the part already holds so only new items come back |
| Workers (shared fleet, kinds `guide-research`, `guide-review`) | Basics, posts from X (sample stories on Claude), interviews, then how to start once the interviews are validated | The one part |
| Validators (one per part) | Take out or correct items that break the part's rules (soft skills in basics, a `prepares` name that is not a real format, a post with no real link) | The same |
| Presentation | Writes the two-sentence summary over every post | Merges without repeats; rewrites the summary when posts were added; new interview formats get steps in how to start; writes the three suggested requests for the "Add more" window |

**The same for every career.** `GUIDE_CONTRACT` in `careerDiscovery.ts` is what every guide holds, whatever the career: the four parts in order; the basics led by technical skills by kind (a career with little software lists its instruments, equipment or materials as tools); a two-sentence summary over the posts; every way the career assesses people (interview, audition, portfolio, licensing exam, trial shift); and steps in how to start for each. The master's plan and the presentation agent are told it. The summary is checked in code too: a guide with none, or one over 60 words, gets it written when it is next opened.

Every step is written to the guide's activity log (`activity`, tagged with the ask it belongs to), which the "Add more" window shows while the agents work.

## Shared opportunities table

Every posting the agents keep for any student is also written once to a shared Postgres table (`src/opportunities/`), under its canonical link. A student's memory still holds their own feed, with their match score and the reason it fits them; the table holds only what is true of the posting itself, so it can be filtered and searched across students.

- **Where it lives.** With `DATABASE_URL` set, a hosted Postgres that every copy of the backend shares. Without it, an embedded Postgres in `backend/.data/opportunities-db`, which is one computer's table and not shared. `OPPORTUNITIES_DB=off` switches it off.
- **How postings get in.** Each save of a student's memory also writes that memory's postings to the table (`feedCatalog`). The save never waits on the table or fails because of it. `npm run opportunities:backfill` copies the postings already in the local memory file.
- **What a row holds.** The posting's link and apply link, kind, title, organizer, place, field, keywords (`tags`), deadline, and a one or two sentence description the reader agent writes from the page. Postings read before descriptions existed, and samples, have none until they are next checked.
- **Reading it.** `GET /api/opportunities` takes `q`, `type`, `origin` (`live` by default; invented samples only with `prepared` or `all`), `deadlineFrom`, `deadlineTo`, `limit` and `offset`, and returns `{ total, opportunities }`, soonest deadline first and closed postings last. A date that is not in the calendar, or an `offset` too large to be one, is answered with 400. `GET /api/opportunities/counts` returns how many it holds.
- **Hosting it.** Create a Postgres database (Neon and Supabase both have a free tier), put its connection string in `backend/.env` as `DATABASE_URL=postgresql://...`, and restart the backend: the table and its indexes are created on start, and the start-up log prints `postings: shared table in Postgres at <host>`. Then run `npm run opportunities:backfill` once to copy in the postings already found. The connection string holds the password, so it stays out of the repo.
- **Not built.** The agents do not read the table yet: a search still goes to the web for a posting another student already has. The feed is still built from each student's own memory. It has only run on the embedded database, never against a hosted Postgres. Memories kept in Firestore are not backfilled.

## The demo student

A visitor who looks around without an account sees one shared demo student: John, a computer science junior at UC Berkeley (`src/agents/demoStudent.ts`). His feed holds 22 real postings, each read from its own page on 2026-11-25: hackathons on Luma, UC Berkeley research, scholarship, club and event pages, and summer 2027 internships on companies' own careers pages.

- **Nothing in it is invented.** Each posting links to the page it was read from and is stored as `live`. A deadline or start time is there only with the words it was read from; a deadline the page does not give is shown as unknown. The match score and the sentence on why it fits John are a judgement made from his profile, not something the page says.
- **How it is loaded.** `withDemoStudent` hands John's memory to the demo student when nothing is saved for them, or when what is saved is still the earlier invented student (Maya) unchanged. A demo profile a visitor has renamed is left alone. Signed-in students are never given it.
- **It counts as one search already made,** so opening the demo does not start a simulated search. With no model connected, a search the visitor starts by hand still adds simulated postings, marked as samples.
- **It goes out of date.** The list is a snapshot: postings close and events pass. Refresh the file, or connect a model and let the agents search. The postings were gathered by a web check, not by an agent run, and say so in `foundBy`.

## Usage tracking

What students do in the app is recorded so the team can see whether they come back and act on what the agents find (`src/usage.ts`). The rows go in a `usage_events` table in the same database as the shared opportunities table, so it is shared only when `DATABASE_URL` is set.

- **What a row is.** One thing that happened: a day a signed-in student used the app (`visit`, once a day, days in UTC), a `save`, a save taken back (`unsave`), a `like`, `dislike`, `open` or `apply`, or a finished agent `run` with how many postings it added. Each row says whether it was on a real posting, a sample, or unknown, and the numbers below count real ones only.
- **What it never holds.** A student is stored under a one-way code made from their account id. No name, email, profile or résumé text is written. Guests are not counted, because everyone who is not signed in shares one guest memory. Deleting an account deletes its rows.
- **How rows get in.** Reactions and runs are read from the student's memory each time it is saved (`trackUsage`), so nothing in the agent system or the dashboard reports them, and a memory read twice adds nothing. A visit is noted when a signed-in request arrives. A write never holds up or fails a student's request.
- **The numbers.** `GET /api/metrics` returns students, active in the last 7 and 30 days, the week 2 return rate (of students whose first day was at least 14 days ago, how many came back on days 7 to 13), and for real postings: found by live runs, saved, applied, saved per found and applied per saved. A rate with nothing to divide by is `null`, not zero.
- **Who can read them.** Only a request with `Authorization: Bearer <METRICS_TOKEN>`. With no `METRICS_TOKEN` set the route answers nobody. `npm run usage:report` prints the same numbers from a terminal, and with `-- --fill` first copies the reactions and runs already in the local memory file. `USAGE_TRACKING=off` stops the recording.
- **Limits.** A removed save is not subtracted. "Found" counts only runs known to be live, which is the latest run of each memory; older run outlines do not say, and count as unknown. Postings shown on screen are not recorded, so saved per found is against what the agents added, not what the student scrolled past. It has only run on the embedded database. The app does not yet tell students that usage is recorded; say so on the sign-up page before real students use it.
