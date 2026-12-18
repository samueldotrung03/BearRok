# BearRok

An autonomous multi-agent system that finds internships, events, clubs, programs and competitions for a college student and delivers them as a scrollable, Reels-style feed, with a career roadmap and an application tracker built in.

**BearRok** brings internships, events, clubs, programs, and career paths to one student, then keeps a roadmap and the applications.

**Bold** is an agent or a part of BearRok. *Italic* is a limit. <u>Underline</u> is a rule you must not miss.

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?style=flat&logo=nodedotjs&logoColor=white)

<u>There is no license file</u> in this repo, and there are no GitHub workflows.

## Contents

1. [The problem](#the-problem)
2. [The solution](#the-solution) · [Why now](#why-now)
3. [Demo and features](#demo-and-features)
4. [Tech stack](#tech-stack)
   - [How it fits together](#how-it-fits-together) · [The run, step by step](#the-run-step-by-step) · [What one run does](#what-one-run-does) · [Meet the agents](#meet-the-agents) · [Search, career guides and roadmaps](#search-career-guides-and-roadmaps)
   - [Technical highlights](#technical-highlights) · [Why you can trust it](#why-you-can-trust-it)
   - [Run it locally](#run-it-locally) · [Try it](#try-it) · [Configuration](#configuration) · [Tests](#tests) · [Repo layout](#repo-layout)
5. [Key metrics](#key-metrics)
6. [Roadmap](#roadmap)
7. [Read next](#read-next)

## The problem

Opportunities for students are scattered across company career pages, department sites, club pages, event listings and newsletters. Students find out about most of them too late, deadlines sit on pages nobody revisits, and a posting that closed last week looks the same as one that is still open. Searching is a chore students put off, so they apply to the few things they happened to see instead of the ones that fit them best.

A student hears about internships, events, clubs, research, scholarships, and careers in different places. Deadlines live on organizer pages, and a closed posting is easy to miss. **BearRok** keeps one feed, one roadmap, and a list of applications for that student.

## The solution

BearRok flips the search around: instead of the student searching, a team of AI agents searches for them, on its own schedule, and only keeps postings it can back up with the organizer's own page. Results arrive as a feed that is as easy to scroll as Reels, and every save, like and dislike teaches the ranking what to show next. The same profile then drives a roadmap toward the student's career goal and a tracker that keeps deadlines on their calendar.

### Why now

The listings already exist on organizer pages, department sites, and event listings. What a student still does by hand is keep the ones that fit, notice the deadline, and remember where an application stands. **BearRok** is that list, a roadmap toward a career goal, and a tracker. Order comes from this student's history. An older draft of this README described the feed as the X For You algorithm. That was a plan. <u>This is not the X For You algorithm</u>. <u>No pass^k evaluation has been run</u>.

## Demo and features

These are the running app, desktop width, with the backend up and no model connected. The guest is the demo student John, a computer science junior at UC Berkeley. Sample path counts on the roadmap are labeled on the page as a draft.

### For You reel with AI-designed posters

![For You reel showing a research program poster with Save, Like, Dislike, Details and Open actions](docs/screenshots/feed.png)

The home screen is a vertical, one-card-at-a-time reel. Each opportunity is remade as a portrait, social-media-style poster: the presentation agent writes the hook line, headline, stat blocks, chips, colors and layout, and when the source has its own flyer, the agent reads it and keeps its wording and look while reflowing it into portrait. Every number or month on a poster must appear in the posting or flyer (`checkPoster` in `backend/src/agents/poster.ts` strips anything that doesn't), so a poster never shows a guessed date, prize or pay figure. Save, Like and Dislike feed straight back into ranking, every fifth reaction triggers a new search, and "Why this?" shows the one-sentence reason the agents wrote for the card.

The For you reel for the demo student. The badge says Simulated agents. These cards were read from organizer pages on 2026-11-25. <u>These cards are not a live agent run</u>.

### An autonomous agent team that searches for you

![Live view of a simulated run: master agent, four search managers, worker fleet and validation agents](docs/screenshots/agent-run.png)

A run starts on its own: on a profile change, after five reactions, when the feed drops below its target, on a daily Automode schedule, or by hand. A **master** agent reads the student's profile, résumé text and memory and writes the brief. Code then plans one **search manager** per category the student wants (internships, events, clubs, competitions), and each manager splits its assignment into at most three search jobs. A **worker fleet** of scouts and extractors runs those jobs on a shared queue with a concurrency cap, per-run and per-manager budgets, one retry per job and link de-duplication across managers (`fleet.ts`). Two **validation** agents then review every posting, one for status (is it still open?) and one for fit (a 0 to 100 match score). Finally, a **presentation** agent writes each card's reason and poster. The backend streams every step over Server-Sent Events, so the app and this live view draw the run as it happens.

### Every card checked against its source

Before a live card is kept, the host code fetches the posting page itself. An unreachable link drops the card, and a deadline is stored only if every sentence of 12 or more characters in the agent's quoted evidence actually appears on that page (`gateLiveCard` and `quoteOnPage` in `evidence.ts`). When the listing gives no deadline, a dedicated **deadline finder** runs three targeted queries and is held to the same quote check. A guard in `reviewGuard.ts` overrules reviewers that reject a posting only because they "could not confirm" something, or that judge a question outside their own role.

### Today

![Today page with the week, upcoming due dates and application count](docs/screenshots/today.png)

The Today page is the student's daily view: a greeting, the week ahead, upcoming due dates, and the current application count, so nothing with a deadline this week is missed.

Today. The page greets John and shows the week, due dates, and an empty application count. The badge says Simulated agents.

### Applications, reminders, Calendar and Sheets

Every opportunity can move through Interested, To apply, Applying and Applied, with the status stored on the student's account. An application reader agent pulls the prompts and required materials from the apply page for the four strongest new cards. Reminders default to 7, 2 and 0 days before a deadline. With Google connected, the backend creates the deadline as an all-day Google Calendar event with matching pop-up reminders, and writes Saved and Applications into one linked Google Sheet in the student's Drive. Both use OAuth tokens minted server-side per call, and no token is ever sent to the page.

Applications (`/applications`) and Saved (`/saved`) were empty for this guest: no applications yet, and nothing saved. Those two screens are not included.

### Roadmap to a career goal

![Roadmap toward a software engineering internship, with recommended steps](docs/screenshots/roadmap.png)

The roadmap turns a career goal into a set of concrete options (courses, projects, programs and applications), grouped by direction and labeled (Recommended, Most people did this) so the student can pick their own mix. With a model connected, it runs one capped web search (`maxTurns 2`, plus X search when enabled), then a tool-free writing pass that may only use what the search found, with a second fill if the draft comes back thin. With no model, the page draws a labeled draft from fixed rules instead.

Roadmap for the career goal Software engineering. The page says Grok is not connected and that this is a draft by fixed rules. The "12 people who reached Software engineering" line is counted from sample path profiles in `dashboard/src/data/sample.ts`, not from a model.

### Career discovery

![Career discovery page with a career goal field](docs/screenshots/discover.png)

Career discovery writes a guide to a career the student names: a career master plans each part, one capped search gathers sources, and researcher, validator and presentation agents write and check each section with no tools. "Add more" lets the student ask a follow-up, and the career master decides whether it belongs on the guide or should become a feed search instead.

Career discovery with the goal filled in and no guide written yet. The empty panel says to type or pick a career.

### Search

![Search page with web and profile toggles](docs/screenshots/search.png)

Search answers a direct question ("summer research in robotics") with ranked results. With the web toggle on, it runs one capped web lookup and then a tool-free answer step that is told not to search again. With it off, the model may rank only the student's own saved postings. With no model, it falls back to a local search and says so on the page.

Search before any query. The web and profile toggles are on. Nothing was searched for this picture. If you search with no model, the page says only your own postings were searched.

### Bring your own model: Claude, ChatGPT or Grok

![Agents page asking to connect Claude, ChatGPT or Grok](docs/screenshots/agents.png)

The agents run on the student's own subscription through that company's command-line app: Claude Code, OpenAI Codex or the Grok CLI. Each harness is launched with API-key variables stripped from its environment, so it can only use the signed-in subscription. Connecting a harness proves it works (the CLI is found, then answers a tiny prompt) before it is marked connected, and the agents switch harness without a restart. The xAI Responses API is also supported, with server-side `web_search` and `x_search` tools. Each agent tier (master and managers, workers, validators) can be assigned its own model.

Agents with no model connected. The page says to connect a model first. It does not draw a simulated fleet. The badge still says Simulated agents.

### Desktop app

The dashboard also ships as a packaged Electron app for macOS with a bundled backend. Sign-in goes through the system browser: the app generates a random verifier, opens the browser with its SHA-256 hash as the session id, and is the only party that can redeem the result, once (`desktopAuth.ts`), so Google's sign-in page never runs inside the app window.

## Tech stack

- **Frontend:** React 19, React Router 8, Vite and Tailwind CSS 4, written in TypeScript. 19 page components, including the reel, Today, Roadmap, Career discovery, Search, Applications, Saved, Calendar, Agents and Profile. Packaged as an Electron desktop app with `@electron/packager`.
- **Backend:** TypeScript on Node.js 24, run directly with no build step, serving a Hono HTTP API with 29 routes. Run events and activity stream to clients over Server-Sent Events (`hono/streaming`), and every model response is parsed against a Zod 4 schema before the host uses it.
- **Agents:** a custom orchestration layer (`backend/src/agents/`) of master, search managers, worker fleet, validators and presentation agents, plus career and roadmap writers. The host is deterministic code that plans, budgets, checks evidence and ranks. Models only fill roles.
- **Models:** Grok through the xAI Responses API (tiered `grok-4.5` and `grok-4.3` defaults) or the Grok CLI, Claude through Claude Code, and ChatGPT through the Codex CLI, selected per computer and per agent tier.
- **Ranking:** a backend scorer (`scoring.ts`) modeled on the structure of X's open-source For You algorithm at small scale. It predicts per-action probabilities from the student's own history and combines them with positive and negative weights. A browser-side ranker (`dashboard/src/state/ranking.ts`) re-orders the reel with candidate sourcing, visibility filtering, a weighted engagement score and diversity heuristics. Neither uses a trained model.
- **Data:** Firebase Auth (Google and email sign-in) and Firestore for signed-in students, a local JSON store for guests, and a shared opportunities table in Postgres (Neon via `pg`, or embedded PGlite when no `DATABASE_URL` is set).
- **Integrations:** Google Calendar and Google Sheets APIs over OAuth, and résumé text extraction from PDF (unpdf) and Word files.
- **Testing:** Node's built-in test runner for the backend and Vitest for the dashboard, with strict TypeScript type checks on both.

### How it fits together

```mermaid
flowchart LR
  App["Dashboard<br/>React 19 + Vite<br/>(web or Electron)"]
  subgraph Backend["Backend (Hono on Node 24)"]
    API["HTTP API + SSE stream"]
    Host["Agent host<br/>plan · budget · evidence gate · rank"]
    Fleet["Worker fleet<br/>queue, caps, retry, dedupe"]
  end
  Models["Claude Code · Codex CLI<br/>Grok CLI · xAI API"]
  Web["Organizer pages<br/>(fetched by the host)"]
  Store[("Firestore · local store<br/>Postgres / PGlite")]
  Google["Google Calendar<br/>Google Sheets"]

  App <-- "REST + live run events" --> API
  API --> Host --> Fleet
  Host -- "schema-checked calls" --> Models
  Fleet --> Models
  Host -- "verify links + quotes" --> Web
  Host --> Store
  API --> Google
```

The dashboard talks to one Hono backend over REST and subscribes to a Server-Sent Events stream while a run is live. Inside the backend, the agent host owns the whole run: it plans the manager lineup, dispatches jobs to the worker fleet, sends each role's prompt to whichever model harness is connected, and parses every answer against a Zod schema. It then fetches organizer pages itself to verify links and quoted deadlines, ranks what survives, and stores it per student. A stop signal (`withSignal` in `stop.ts`) reaches every model call and page fetch started inside a run, so stopping a search cancels in-flight work immediately while keeping the cards already verified.

#### The run, step by step

The **Host** is code, not a model. **SimBrain** is the stand-in when no model is connected.

Gold nodes are the **Host**. Blue nodes are one model call.

1. Plan

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontFamily": "Arial, sans-serif", "fontSize": "16px"}}}%%
flowchart LR
  h1["Host<br/>Plans four slots"] --> m["Master<br/>Writes the brief"] --> h2["Host<br/>Writes the kind back"]
  classDef host fill:#fff6d8,stroke:#b08900,color:#1a1a1a
  classDef agent fill:#eef2ff,stroke:#3b4cca,color:#1a1a1a
  class h1,h2 host
  class m agent
```

2. Search

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontFamily": "Arial, sans-serif", "fontSize": "16px"}}}%%
flowchart LR
  sm["Search manager<br/>At most three jobs"] --> sc["Scout<br/>Returns title and URL"] --> h3["Host<br/>Slices the leads"]
  classDef host fill:#fff6d8,stroke:#b08900,color:#1a1a1a
  classDef agent fill:#eef2ff,stroke:#3b4cca,color:#1a1a1a
  class h3 host
  class sm,sc agent
```

3. Read

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontFamily": "Arial, sans-serif", "fontSize": "16px"}}}%%
flowchart LR
  ex["Extractor<br/>Opens the lead"] --> st["Status reviewer<br/>May reject"] --> cr["Criteria reviewer<br/>Scores, no reject"]
  classDef host fill:#fff6d8,stroke:#b08900,color:#1a1a1a
  classDef agent fill:#eef2ff,stroke:#3b4cca,color:#1a1a1a
  class ex,st,cr agent
```

4. Keep

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontFamily": "Arial, sans-serif", "fontSize": "16px"}}}%%
flowchart LR
  h4["Host<br/>Drops and gates"] --> df["Deadline finder<br/>If no deadline"] --> pr["Presentation<br/>Writes one reason"]
  classDef host fill:#fff6d8,stroke:#b08900,color:#1a1a1a
  classDef agent fill:#eef2ff,stroke:#3b4cca,color:#1a1a1a
  class h4 host
  class df,pr agent
```

5. Order

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontFamily": "Arial, sans-serif", "fontSize": "16px"}}}%%
flowchart LR
  h5["Host<br/>Ranks the feed"]
  classDef host fill:#fff6d8,stroke:#b08900,color:#1a1a1a
  classDef agent fill:#eef2ff,stroke:#3b4cca,color:#1a1a1a
  class h5 host
```

1. The **Host** plans four manager slots with `planLineup` and names them. The **Master** writes the brief, the lenses, and the focus. The **Host** writes kind, name, and category back over that answer.
2. Each **Search manager** returns *at most three jobs*. A **Scout** returns title-and-URL leads. The **Host** slices that list: *two leads on the CLI*, and *four on the API* and for **SimBrain**.
3. An **Extractor** opens the lead. The **Status reviewer** may reject the posting. The **Criteria reviewer** scores a match from 0 to 100 and does not reject it. A rejection that rests only on whether it is open, or on something not confirmed, is overruled in `reviewGuard.ts`.
4. The **Host** drops a posting that fails `hardCheck` (the **Status reviewer** said it is closed, the deadline has passed, or there is no real link) and one under the student's minimum. The default is a *match minimum 30*.
5. On a live run, `gateLiveCard` fetches the posting page. An unreachable link drops the card. A blocked fetch keeps the card and clears the deadline. A deadline quote stays only when every sentence of 12 or more characters is on the page. A skipped link check counts as blocked.
6. If the organizer pages stated no deadline, and the fetch was not blocked, the **Deadline finder** is the only extra-listing search. It runs *three deadline queries*: the title plus "deadline", the title plus "apply by", and the title plus the year. A date is stored only when `quoteOnPage` passes and the date is not in the past.
7. The **Presentation manager** writes *one reason sentence* per card. It does not order the feed. The **Host** orders with `rankFeed` in `backend/src/agents/scoring.ts`, from the student's history. Those estimates come from that history, not from a trained model. The dashboard orders the reel again in `dashboard/src/state/ranking.ts`. That browser ranker is a stand-in on the student's own saves, likes, and dislikes. It is not the X For You algorithm.
8. Stop runs inside `withSignal`. A `StoppedError` ends model calls and page fetches that are still going. Cards already kept stay in the feed.

Each live agent is one model call checked against a schema. **SimBrain** fills the same roles from an invented catalog. The demo feed is a different set of cards, loaded in advance, and opening it does not start a search.

#### What one run does

<pre>
One run
├── Starts
│   ├── manual request, profile change, schedule, or automode
│   ├── the fifth save, like, or dislike (`feedbackThreshold` <i>5</i>)
│   ├── a fill when the feed is under its target
│   ├── a first visit only when `runCount` is 0
│   └── the demo student is stored with `runCount` 1, so opening that feed does not search
├── CLI size
│   ├── about <i>8</i> cards
│   ├── <i>2 leads</i> per <b>Scout</b>
│   ├── `GROK_CLI_CONCURRENCY` <i>3</i>
│   └── `LIVE_MAX_JOBS` <i>12</i>
├── API and simulation size
│   ├── target `FEED_MIN` <i>12</i>
│   ├── scout cap <i>4</i>
│   └── up to `FEED_FILL_MAX_RUNS` <i>4</i>
├── Kept card
│   ├── stored as it is kept, origin `live` or `prepared`
│   ├── the presentation reason is stored beside it
│   ├── the <i>four strongest new cards</i>, by match, go to the <b>Application reader</b>
│   ├── when the shared opportunities table is open, saving memory copies postings into it
│   └── the search does not read that table
└── Reminders
    ├── default <i>7, 2, and 0 days</i> before a deadline
    ├── the app records them and <u>sends no email</u>
    └── with Google Calendar connected, the same offsets are popup minutes
</pre>

#### Meet the agents

Opportunity search roles that the **Host** actually calls:

| Role | May | May never |
| --- | --- | --- |
| **Master** | Write the brief, lenses, and focus. Read the profile, résumé text, and memory | Assign manager kinds or names. The **Host** overwrites those |
| **Search manager** | Turn one assignment into *at most three* search jobs | Cover another manager's kind. The **Host** set the kind |
| **Scout** | Return title-and-URL leads, sliced to the cap | Invent a URL the **Host** will trust without the later checks. On the CLI, the system string says not to open pages; the CLI wrapper still says to open them when `maxTurns` is omitted |
| **Extractor** | Open the lead and fill a record with quotes from that page | Search other listings for a deadline. That is the **Deadline finder**'s job |
| **Deadline finder** | Run the three named queries and return a date, a URL, and a quote | Store the date by itself. The **Host** checks the quote and drops past dates |
| **Status reviewer** | Keep or reject from the posting's own page | Set the match score |
| **Criteria reviewer** | Score the match | Reject the card. The **Host** applies the minimum |
| **Presentation manager** | Write one reason sentence per card | Order the feed or write the roadmap. The on-screen role string still says it orders the feed. `present()` does not |
| **Application reader** | Read prompts and required materials on the apply page, for up to *four* new cards | Decide whether the card stays in the feed |

Career discovery, when a student asks for a guide:

| Role | May | May never |
| --- | --- | --- |
| **Career master** | Name the career and set each part's angle (`career_plan`). On "Add more", decide whether the ask stays on the guide or belongs on the feed (`career_ask`) | Search. Those calls set no tools |
| **Career manager** | Nothing as a model. `managerBrief` writes the **Researcher**'s job as text | Call a model. `CAREER_TIERS.manager` is `none` |
| **Career search** | One search, *maxTurns 2*. `x_search` only when the harness provider is Grok | Look for internships or postings. The prompt forbids that |
| **Researcher**, **validator**, **presentation** | Write or check one part from the notes already gathered. No tools are set | Search. Voices on a harness that is not Grok are sample stories, and the code labels them that way |

**SimBrain** implements the same opportunity-search brain when no model is connected. Other model calls in `grokBrain.ts`: **calendar event**, **calendar sorter**, **illustrator**, **poster designer**, **poster art review**, **icon drawer**, and **application drafter**.

#### Search, career guides and roadmaps

The dashboard is a React app on Vite, port 5173. It calls the backend at `VITE_API_URL`, default `http://localhost:8787`. The feed on screen is the backend's cards only. If the backend is down, the pages say so and stay empty. `Feed.tsx` then reorders those cards with `rankFeedDetailed`.

Search from the search page is separate from a feed run. With a model and the web toggle on, `writeSearch` does one lookup (`web_search` only, *maxTurns 2*) and then fills the answer with no tools. The fill is told not to search. With a model and the web toggle off, the tool list is empty and the prompt says to rank only the student's own postings. `x_search` is not on this path. With no model, the local search marks `ai` false, and the page says: "Grok is not connected, so only your own postings were searched." It does not call the web route. That route, `POST /api/students/:id/search`, answers 503 if it is called with no model.

A career guide is one search (*maxTurns 2*), then a **Researcher**, a **validator**, and a **presentation** writer, each with no tools. `x_search` is included only when `provider()` is `grok`.

A roadmap is one search (*maxTurns 2*), then a fill with no tools. If the draft is thin, it is filled once more, still with no tools. `x_search` is included only when `config.xSearch` is on. With no model, the roadmap route answers 503 and the page draws the fixed-rule draft you see in the screenshot.

Opportunity workers (`tools()` in `grokBrain.ts`) get `web_search`, plus `x_search` when `XAI_X_SEARCH=1`. That includes the **Scout**, the **Extractor**, and the **Deadline finder**.

An older clubs-and-events worker in `workers.ts` is still in the tree, with its own *maxTurns 2* search. The feed run goes through `AgentSystem`, not that file.

Google sign-in, Calendar, and Sheets are optional. Their variables live in `googleOAuth.ts`, not in the table below.

### Technical highlights

- **The host is code, and models only fill roles.** Lineup planning, job budgets, lead caps, evidence checks and feed ordering are deterministic TypeScript in `backend/src/agents/`. A model can't assign itself a category, exceed three jobs per manager, or get a card into the feed without passing `hardCheck` (closed, expired or unlinkable postings are dropped) and the student's minimum match score.
- **Quote-verified deadlines.** Agents must return the sentence their deadline came from, and the host re-fetches the page, strips tags and emoji, normalizes whitespace, and keeps the date only if every sentence of 12 or more characters in the quote is on the page (`evidence.ts`). A blocked fetch keeps the card but clears the unverifiable deadline rather than guessing.
- **Bounded, cancellable search.** Search turns are capped per call (`maxTurns`). Lead lists are sliced after the model answers (two leads per scout on the CLI, four on the API). Search and writing are split into one capped lookup followed by a tool-free fill, so a writer can't wander off and keep browsing. An `AsyncLocalStorage`-scoped abort signal (`withSignal`/`currentSignal`) propagates cancellation to every nested call without threading it by hand.
- **A worker fleet with real scheduling.** `fleet.ts` is a shared job queue with a concurrency cap, per-run and per-manager budgets, one retry per job, exempt follow-up jobs for kept postings, and URL de-duplication across all managers, so four managers searching in parallel never pay twice for the same page.
- **Subscription-only model harnesses.** `harness.ts` launches the Claude, Codex or Grok CLI with every API-key variable removed from the child environment and proves each connection with a live round-trip before trusting it. The choice is stored per machine, because CLIs and their sign-ins live on the machine, not in the student's account.
- **Offline evaluation and live probes.** `taskScore.ts` scores kept cards against a frozen task set of saved HTML fixtures (expected titles and deadline quotes) with no network and no model. `npm run probe:live` checks deadline quotes against three live pages.

#### Why you can trust it

<pre>
Trust
├── <b>Host</b>
│   ├── plans kinds and names before the <b>Master</b> (`planLineup` in `lineup.ts`)
│   ├── writes kind, name, and category back (`system.ts`)
│   ├── slices leads after the model answers (`data.leads.slice`)
│   ├── CLI target <i>8</i>, and `FEED_MIN` does not change it (`engine()` in `server.ts`)
│   ├── API and simulated target <i>12</i>, scout cap <i>4</i>, <i>at most four fills</i> (`config.feed`, `DEFAULT_OPTIONS`)
│   ├── parses every live call (`grokJson` calls `schema.parse`)
│   ├── stops with `withSignal` and `StoppedError` (`stop.ts`)
│   ├── drops closed, expired, or unlinkable cards before the score (`hardCheck` in `match.ts`)
│   ├── keeps the criteria verdict, then applies the minimum, <i>default 30</i> (`meetsThreshold`)
│   ├── overrules a groundless rejection (`groundlessReject` in `reviewGuard.ts`)
│   ├── live gate (`gateLiveCard` in `evidence.ts`)
│   │   ├── unreachable link drops the card
│   │   ├── blocked fetch keeps the card and clears the deadline
│   │   └── a quote stays only if each sentence of 12 or more characters is on the page
│   └── stores another listing's deadline only after `quoteOnPage`, and not if the date has passed
├── <b>Search manager</b>
│   └── <i>at most three jobs</i> (`planJobs` keeps `data.jobs.slice(0, 3)`)
├── <b>Scout</b>
│   ├── <u>the CLI <b>Scout</b> is told not to open pages, but that call omits maxTurns, so grokCli.ts also says to open them. The <b>Host</b> still slices to <i>two leads</i></u>
│   ├── when `scoutMaxLeads` is set, that string also says to run the query once and return <i>at most two title-and-URL pairs</i>
│   ├── tools are `web_search`, plus `x_search` when `XAI_X_SEARCH=1`
│   └── the API prompt does not say to skip opening pages
├── <b>Criteria reviewer</b>
│   └── scores the match and does not reject
├── <b>Deadline finder</b>
│   └── its prompt says to open pages, and it also omits maxTurns, so those two lines agree
├── <b>Search</b>
│   ├── web off: `tools: []`, and the prompt says to rank only the student's own postings
│   └── web on: one lookup (`web_search` only, <i>maxTurns 2</i>), then a fill with no tools that says not to search
├── <b>Roadmap</b>
│   ├── one search, then a fill with no tools (`writeRoadmap`)
│   ├── a thin draft is filled again with no tools
│   └── `x_search` only when `XAI_X_SEARCH=1`
└── <b>Career</b>
    ├── one search (`careerSearch`, <i>maxTurns 2</i>), then writers with no tools
    └── `x_search` only when the harness provider is Grok, not from `XAI_X_SEARCH`
</pre>

`GROK_CLI_ALWAYS_APPROVE` stays unset. `1` would pass `--always-approve`, which also approves shell and file tools.

### Run it locally

**One minute.** Node 24 or newer. Two terminals, from a clone of this repo.

```
git clone https://github.com/samueldotrung03/BearRok.git
cd BearRok/backend
npm ci
npm run dev
```

```
cd BearRok/dashboard
npm ci
npm run dev
```

Open http://localhost:5173. With no Firebase web settings, sign-in is off and the app opens as the guest demo student. The backend must be running. The dashboard does not ship its own sample feed.

With no settings, sign-in is off and the app opens as the guest demo student, and the agents run in simulated mode on sample data. To run real agents, connect Claude, ChatGPT or Grok on the Settings page (the CLI must be installed and signed in on that computer), or start the backend with `XAI_API_KEY` set. Live runs spend model time.

Other commands:

```bash
cd backend   && npm test && npm run typecheck   # backend tests and type check
cd dashboard && npm test && npx tsc --noEmit    # dashboard tests and type check
cd dashboard && npm run app:package             # build the macOS desktop app
```

#### Try it

##### Sample app

Start the backend with no `XAI_API_KEY` and no harness connected in Settings. Start the dashboard. Sign-in stays off unless `FIREBASE_WEB_API_KEY` and `FIREBASE_PROJECT_ID` are set, and the app enters as the guest. Today greets John. The feed is his preloaded postings (`origin` `live`, found by a web check on 2026-11-25). The badge says Simulated agents because no model is connected.

The Agents page hides Run now until a model is connected. The backend still builds a **SimBrain** when nothing is connected. A run that does start, such as `POST /api/students/:id/runs`, searches the invented catalog in `backend/src/agents/catalog.ts` (those links are `example.org`) and stores cards with origin `prepared`. That catalog is not the feed in the screenshot.

`VITE_NO_SIGNIN` and `VITE_SAMPLE_FEED` are not read by the app. The only dashboard flag is `VITE_API_URL`.

##### Backend

```
cd backend
npm ci
npm test
npm run typecheck
npm run dev
```

`npm run dev` listens on port 8787. Guest memory stays in a local file. Signed-in students can use Firestore when account storage is configured.

##### Live model

Connect Claude, ChatGPT, or Grok in Settings, or set `XAI_API_KEY` for the xAI API. A feed run, a career guide, or a roadmap spends model time. <u>Leave GROK_CLI_ALWAYS_APPROVE unset</u>.

The model does not open this app. The dashboard is a page on your machine. <u>Grok cannot open 127.0.0.1</u>.

On the CLI, a run is the smaller one: *feed target 8* and at most *two leads on the CLI* per **Scout**. On the API, the *feed target 12*.

#### Configuration

Only variables read in `backend/src/config.ts`, plus the one dashboard flag. Defaults are what the code uses when the variable is unset.

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `8787` | Backend port |
| `XAI_API_KEY` | unset | Selects the xAI API when no harness is active |
| `XAI_BASE_URL` | `https://api.x.ai/v1` | API base |
| `XAI_MODEL` | `grok-4.7` | Fallback model name |
| `XAI_MODEL_HIGH` | `grok-4.7` | Read, and assigned to no level |
| `XAI_MODEL_NORMAL` | `grok-4.5` | Master, managers, validators, presentation |
| `XAI_MODEL_LOW` | `grok-4.3` | Workers |
| `CLAUDE_CLI_TIMEOUT_MS` | `240000` | Claude CLI call timeout |
| `CLAUDE_EFFORT` | unset | Passed through as `--effort` when set |
| `LIVE_MAX_JOBS` | `12` | Job cap on a CLI run |
| `FEED_MIN` | `12` | Feed target for the API and for simulation. The CLI target stays 8 |
| `FEED_FILL_MAX_RUNS` | `4` | How many times a short feed may search again |
| `CODEX_CLI_TIMEOUT_MS` | `240000` | ChatGPT CLI call timeout |
| `GROK_CLI_ALWAYS_APPROVE` | unset | Leave unset. `1` passes `--always-approve` |
| `GROK_CLI_TIMEOUT_MS` | `240000` | Grok CLI call timeout |
| `GROK_CLI_EFFORT` | `low` | Reasoning effort. An empty value uses the CLI default |
| `GROK_CLI_CONCURRENCY` | `3` | CLI processes at once |
| `XAI_X_SEARCH` | off | `1` adds `x_search` for opportunity workers and the roadmap search. Career search does not use this flag |
| `STUDENT_STORE` | local file | `account` stores signed-in students in Firestore |
| `FIREBASE_SERVICE_ACCOUNT` | unset | Service account JSON path |
| `FIREBASE_WEB_API_KEY` | unset | Both this and the project id turn sign-in on |
| `FIREBASE_PROJECT_ID` | unset | Firebase project |
| `FIREBASE_AUTH_DOMAIN` | unset | Firebase auth domain |
| `MAX_RESULTS_PER_TYPE` | `3` | Cap applied in `pipeline.ts` |
| `GROK_TIMEOUT_MS` | `120000` | API call timeout |
| `PREPARED_STEP_MS` | `1200` | Pause between simulated stages |
| `LOCAL_DATA_FILE` | `backend/.data/store.json` | Guest and local student file |
| `OPPORTUNITIES_DB` | on | `off` disables the shared table |
| `DATABASE_URL` | unset | Hosted Postgres for that table. Without it, a folder on this machine is used |
| `OPPORTUNITIES_DB_DIR` | `backend/.data/opportunities-db` | Local table directory |
| `USAGE_TRACKING` | on | `off` stops it. Rows are keyed by a one-way code, not a name or email |
| `METRICS_TOKEN` | unset | Password for `GET /api/metrics`. With none, that route answers nobody |
| `CAREER_GUIDES_FILE` | `backend/.data/career-guides.json` | Saved guides |
| `VITE_API_URL` | `http://localhost:8787` | Dashboard only, in `dashboard/src/auth/firebase.ts` |

Connecting a model in the running app is Settings, or `XAI_API_KEY` at startup. Which harness is active is decided in `harness.ts`, not by a variable in this table.
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | unset | Google Calendar and Sheets OAuth client (or `GOOGLE_OAUTH_CLIENT_FILE`), read in `googleOAuth.ts` |

#### Tests

Pass counts from the last full run are in [Key metrics](#key-metrics). Run them yourself:

```
cd backend
npm test
npm run typecheck
```

`npm test` is `node --test "test/*.test.ts"`. The files cover the **Host** loop, the evidence gate, lineup, match, search, roadmap, careers, the harness, the Grok CLI argument builder, the demo student, and the shared table.

```
cd dashboard
npm test
npm run typecheck
```

`npm test` is `vitest run`. It covers dashboard state, the browser ranker, and the page helpers.

`npm run grok:check`, `npm run probe:live`, and `npm run roadmap:check` in `backend/` call a live model and spend model time. `npm run opportunities:backfill` and `npm run usage:report` are maintenance scripts, not the test suite.

#### Repo layout

```
backend/           agent host, HTTP API, tests
dashboard/         React app (Vite, port 5173)
website/           pitch site, built files only
docs/screenshots/  the pictures in this README
```

There is no root `package.json`. Install and run each package on its own. Both declare `node` `>=24`.

## Key metrics

| Metric | Value | Source |
|---|---|---|
| Backend tests | 318 passing, 1 skipped, across 40 test files | `npm test` in `backend/`, Dec 18, 2026 |
| Dashboard tests | 603 of 604 passing, across 74 test files (one calendar-planner test against the sample calendar fails) | `npm test` in `dashboard/`, Dec 18, 2026 |
| Type checks | Clean on both packages | `tsc --noEmit` |
| Codebase | ~15,000 lines of backend TypeScript, ~49,000 lines of dashboard TypeScript/TSX | `git ls-files` on `main` |
| API | 29 HTTP routes plus Server-Sent Events streams | `backend/src` |
| Agent roles | 9 opportunity-search roles, 5 career-guide roles, plus calendar, poster, icon and application-drafting agents | `backend/src/agents/` |
| One simulated run | 49 agents across 4 search managers, 30 worker jobs and 14 postings reviewed twice | agent view, simulated mode |

## Roadmap

Still open in this tree:

- The shared opportunities table is written whenever a student's memory is saved. The agent search does not read it.
- Usage rows are recorded for signed-in students. Sign-up does not tell the student that.
- `XAI_MODEL_HIGH` is configured and assigned to no level.
- With no model, the roadmap page is a draft counted from sample path profiles.

Search is already split into a lookup and a tool-free fill, in `search.ts`, `roadmap.ts`, and `workers.ts`. That is not future work.

## Read next

- [backend/AGENT_SYSTEM.md](backend/AGENT_SYSTEM.md) is the design notes. It still says the **Master** decides how many managers each kind gets, and that a card is kept only when both reviewers keep it. `system.ts` does not work that way: the **Host** plans the lineup, and the **Criteria reviewer** does not reject.
- [backend/src/agents/skills/index.ts](backend/src/agents/skills/index.ts) describes the two skills. Its opportunity-search card repeats those two stale lines. Trust `system.ts`.
- [dashboard/README.md](dashboard/README.md) lists the routes. Its opening still says everything comes from `src/data/sample.ts` and that nothing calls the backend. The running app calls the backend.
- [backend/README.md](backend/README.md) is how to run the server.

Built for a Grok hackathon on November 19, 2026, by Brian Huang, Gia Khanh and Samuel Do.
