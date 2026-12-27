# Application help: design

Date: 2026-12-26. Status: waiting for the owner's approval. Checked against commit `a26e903`.

Section 5 lists what the owner decided in conversation. Everything else is the designer's proposal, for the owner to approve with this document. Lines marked **(call)** are the proposals most likely to be questioned.

## 1. Intent

Every morning BearRok finds opportunities that fit the owner. When the owner picks one, BearRok helps finish the application: it fills general information from a profile and drafts written answers in the owner's style. The owner checks everything and submits it themself.

Today BearRok does the first half (search, tracking, an application page). Nothing helps with the application itself: no profile for forms, no saved answers, no writing style, no answer drafting, no extension, and no limit on AI use.

## 2. Goals, non-goals, anti-goals

**Goals**

- One real Greenhouse or Lever application finished from start to finish with BearRok's help (stage 1).
- A writing assistant that drafts a whole answer and refines a highlighted part.
- Drafts with no invented facts. Fixed code guarantees that no number, date, name, link, email or phone number appears unless it is in a source the draft cites. Other claims are checked by a second AI call and read by the owner.
- Drafts that sound like the owner.
- A daily limit on automatic AI use.
- The owner can see what personal data is saved, where, and what was sent to the AI.

**Non-goals**

- Other form sites (Workday, Ashby, university portals, Google Forms).
- Attaching files to the form, including the résumé. File fields are shown as "attach it yourself". **(call)**
- Cloud sync of the new personal data. The files are only shaped so sync can be added.
- Making the morning search find more or better postings.
- New tracking statuses (interview, offer, rejected).

**Anti-goals** (a failure even if the feature works)

- Any invented fact about the owner in text that gets filled.
- Any press of Submit, Next, Apply, or any other button on the job page.
- Reading, storing, sending or filling a password, an ID number, a date of birth or a demographic answer.
- Job-page text causing the AI to do anything other than write text, or causing BearRok to ask the owner for sensitive data.
- New personal data reaching the cloud or the morning search. The one exception is the text of an answer the owner has accepted, which is stored where application answers are stored today (decision 10).

## 3. Constraints from the existing code

- The backend accepts calls from any web page (`cors()` with no options, `backend/src/app.ts:33`) and is not limited to this computer (`serve()` has no hostname, `backend/src/server.ts:129`). With sign-in off, `/api/students/demo/*` needs no credentials.
- The packaged app uses whatever already answers on port 8787 as its backend.
- The whole profile object and 6,000 characters of résumé text go to the AI on every search run (`backend/src/agents/grokBrain.ts:209`). Saving the profile starts a search (`backend/src/agents/system.ts:878-892`).
- In the desktop app a signed-in student's memory is stored in Firestore, about 1 MB per document. The backend can save it only while the app window keeps the sign-in fresh.
- One AI connection is active for the whole computer. Only the Claude connection has hard tool limits (`backend/src/claudeCli.ts:57-72`). It passes the prompt as a command-line argument, which other local programs can see.
- All AI calls except the one-prompt connection check pass through `grokJson` (`backend/src/grok.ts:14-52`). Nothing counts them, and nothing tells it whether a call was automatic.
- Only Grok's out-of-credit error ends a run cleanly. A Claude or ChatGPT limit looks like an ordinary failure.
- `draftApplication` only finds questions. The application page saves each tab from a fixed list of fields and sends the whole tab list on every save.
- Automode runs only while a BearRok window is connected, and a signed-in student's agents exist only after that window has made a request.
- Dependencies are not installed in this folder, so the test suite has not been run against this commit.

## 4. Approaches

Three ways to build the AI part were considered.

- **A. Fixed steps, AI only writes.** Cheapest and most predictable, but the agent cannot choose a step, so it does not meet the request.
- **B. A small planner choosing from a short list of fixed tools.** Code owns everything exact; the AI owns judgment. The AI cannot touch the page, the web or files because no tool does that.
- **C. One free agent with a browser.** Most flexible, but "never presses Submit" becomes a promise, and job-page text reaches a model that can act.

**The owner picked B.** C works against the rules. A is the fallback if B costs too much per answer; section 8 says how that is measured.

## 5. Decisions the owner made

1. First site: Greenhouse or Lever.
2. New personal data lives only on this Mac, in its own file, shaped for cloud sync later.
3. The morning search runs with the app closed, and there is one daily AI limit.
4. Style starts from 3 to 5 past answers the owner pastes, then learns from edits.
5. An assistant refines highlighted text and can write a whole answer.
6. The full assistant exists in both the application page and the extension's side panel.
7. One design, three stages:
   - Stage 1: profile, style, assistant in the application page, extension reads and fills, AI limit.
   - Stage 2: full assistant in the side panel.
   - Stage 3: BearRok in the background every morning.
8. The limit covers automatic work only. Work started by hand always runs.
9. Approach B.
10. Accepted answers stay where application answers are stored today: Firestore when signed in, otherwise this Mac. Everything else new stays on this Mac.

## 6. Design

### 6.1 Parts and who does what

```
Job page (Chrome)                BearRok backend (this Mac)            BearRok app
-----------------                --------------------------            -----------
extension: read fields  ----->   form routes  ->  field matcher (code)
extension: side panel   <-----   fill plan    <-  drafting agent (AI, no tools)   <-> application page
extension: fill approved         vault files (local only)                          <-> profile, style, settings
                                 AI counter (every call)
```

| Action | Who may do it | Never |
|---|---|---|
| Read the page | Extension form reader (fixed code) | The AI |
| Write to the page | Extension filler, only fields the owner ticked | Buttons, links, file inputs, sensitive fields |
| Read or write personal data | Vault routes, called by the app and the paired extension | Search agents, any web page |
| Write text | Drafting agent through the Claude connection with an empty tool list | Any connection that can browse or read files |
| Decide a simple field's value | Field matcher (fixed code) | The AI |

Scope of one drafting session: one application, one form address, one question. The agent works on nothing else.

### 6.2 The local vault (stage 1)

New files in the app's user-data folder beside `store.json`, written with owner-only permissions (0600). They are separate from the student memory, so they never reach Firestore, the search prompts or the shared postings table. Saving them does not start a search.

The vault is keyed by account, with one entry for the guest. Vault routes open only the entry of the student making the request. Deleting an account deletes its entry.

Contents:

- **Contact and identity:** full name, preferred name, email, phone, address parts, links (LinkedIn, GitHub, site).
- **Education:** school, degree, major, start and end dates, graduation date, GPA.
- **Work status:** authorised to work (yes or no), needs sponsorship (yes or no).
- **Facts:** short statements, each with an id, the text, a source and a date. Sources are `résumé`, `profile`, `you typed` and `you answered`.
  - At set-up, experience entries from the existing profile are copied in.
  - One AI call, started by hand, splits the résumé text into fact statements. The owner confirms or drops each one before it is saved. **(call)**
  - A fact can be scoped to one application. It is then used only there and deleted with it.
- **Saved answers:** question, answer, tags, date last used. The owner approved the text, so a saved answer counts as a source the same way a fact does.
- **Writing samples:** text, where it came from, and who wrote it.
- **Style card:** see 6.6.
- **Drafting state**, per application and question: the assistant's latest draft, the sources it cited, open questions, and the owner's answers to them.
- **Edit history:** what the assistant wrote, what the owner kept, and each Accept, Edit or Reject on a refinement.
- **Job text** of each application, in a file of its own, deleted with the application.
- **Sent log:** see 6.9.

Every record has an id and an updated time, and each file has a version number, so a later sync can merge records.

The vault has no field for passwords, ID numbers, date of birth or demographic answers.

### 6.3 Locking the backend (stage 1)

The lock is on whenever the backend is started by the desktop app. A backend run any other way (hosted, or by a developer) keeps today's behaviour and does not offer the vault, form or drafting routes.

- Listen on `127.0.0.1` only. The app and the extension use `127.0.0.1`, not `localhost`.
- Reject any request whose `Host` header is not this address and port.
- **Every `/api` route except the health check and the pairing exchange needs a credential:** the app secret, the extension token, or a sign-in token. The list of allowed origins is a second check, not the main one. The packaged window's origin is `null`, which any web page can also send, so `null` alone never gives access.
- **App secret:** the Electron main process creates it once per launch, gives it to the backend and to the window, and the window sends it in a header. The live stream is read with a header too, so the secret never appears in an address. **(call)** The secret is removed from the environment handed to the command-line AI apps.
- **The packaged app never adopts a backend it did not start.** The health check answers a random challenge using the secret. If the answer is wrong, the app shows "Another program is using BearRok's port" and sends nothing.
- **Pairing:**
  - Settings shows a one-time code: 8 random characters, valid for 2 minutes, single use, replaced after 5 wrong tries.
  - The owner types it into the extension. The exchange is accepted only from an extension origin. The token is tied to that origin and to the student signed in to the app at that moment (or the guest when sign-in is off).
  - The backend stores only a hash of the token. The extension keeps the token in `chrome.storage.local` and sends it only in a header and only to `127.0.0.1`.
  - The token works only on extension routes. Settings can revoke it.
  - If the backend has no current sign-in for that student, the panel says "Open BearRok and sign in" and nothing is saved.

The lock protects against web pages, other extensions and other users of the Mac. It does not protect against programs running as the owner.

### 6.4 The extension (stage 1)

A new `extension/` folder in BearRok, started from the Episteme extension.

**Copied with small renames:** `extract.ts`, `fill.ts`, `merge.ts`, `content.ts`, `types.ts`, the build script, the on-demand injection in `background.ts`, the unit tests and fixtures.

**Rewritten:** `api.ts` (routes, header, port), `errors.ts`, `settings.ts`, all wording. The sentence "stays on this Mac" is removed, because drafts go to Anthropic through the Claude connection.

**Changed behaviour:**

- **Only three sites.** The extension reads and fills only frames whose own host is `boards.greenhouse.io`, `job-boards.greenhouse.io` or `jobs.lever.co`. Elsewhere the panel says "BearRok does not work on this site yet". The copied "generic site" path is removed.
- **Sensitive fields are decided in the extension by fixed code**, before anything leaves the page.
  - Judged from the input type, autocomplete hint, name, label words and option texts.
  - Kinds: password; SSN and other national, tax or bank numbers; passport; driver's licence; date of birth and age; gender; pronouns; race; ethnicity; citizenship or nationality; religion; marital status; veteran; disability, health or accommodation needs; sexual orientation; criminal record or background check; security clearance; salary; a typed-name signature; and any field inside a section headed as voluntary self-identification.
  - A radio, checkbox or select whose label could not be read properly is treated as "not recognised" and handled the same way.
  - For these the extension sends only "one field, kind X". It does not send the label, options or value. The panel shows the label locally with "yours to answer" and no fill control.
- **The extension never sends what is already typed in a field**, only whether the field is empty. A field that already has a value is not overwritten unless the owner ticks it again after a warning shown from the page.
- **Trap fields** that are zero-size, off-screen or transparent are skipped. This is new code.
- **Job text is taken from visible text only**, so the owner can see everything the AI was given.
- **The filler never clicks.** It fills text inputs, text areas and native selects, then sends the `input`, `change` and `focusout` events. The copied lines that try to reach React's internals are removed; they do nothing from an extension. Radios, checkboxes and custom dropdowns are shown with the suggested value and "yours to click". **(call)**
- **Permissions:** `sidePanel`, `storage`, `activeTab`, `scripting`; hosts `127.0.0.1` and the three sites.

**Flow**

1. The owner opens the side panel and presses "Read this form". The extension sends the fields and the job text to the backend.
2. The backend compares the form's site and path, ignoring the query string, with each open application's saved form address and apply link. The panel shows "This form belongs to: …" with the owner's open applications and "New application". Nothing is created until the owner confirms. The confirmed address is saved on the application.
3. The panel shows one card per field: the value, where it came from, and a tick box. A written-answer card also shows who wrote the current text, any check warnings, open questions, and a link to open it in the application page.
4. "Fill ticked" writes only the ticked fields.

**What can be filled.** The backend applies these rules when it builds the fill plan, so the extension never receives other text as fillable:

- A written answer that still contains an open question cannot be ticked.
- A written answer with check warnings can be ticked only after the owner edits it or presses "I checked this".

In stage 1 the panel shows written answers and lets the owner edit the text by hand; a hand edit is saved to the same answer. Drafting and refining happen in the application page. The panel loads the current answers when it opens and has a Refresh control, so text drafted in the app appears without reading the form again.

### 6.5 Fields and questions on the backend (stage 1)

- **Simple fields** (name, email, phone, address, links, school, degree, dates, work status) are matched by fixed code using the autocomplete hint, name and label. The value is read from the vault when the plan is built and is never stored with the application. No match means "needs you"; the AI does not guess.
- **Written questions** become tabs on the application page. `PortalTab` gains: field type, required, options (at most 50), character limit, a field key, source `form`, and who wrote the current text.
- **The server owns the new fields.** The page cannot change them, and a save from the page never removes a tab it did not mention; the page names the tabs the owner deleted.
- **The assistant never writes the answer itself.** A draft goes to the drafting state in the vault. The answer changes only when the owner accepts a draft or types.
- **Reading the form again** adds new questions only. Answers, drafts and open questions are kept. In stage 1 ticks are cleared.
- The existing web-search question finder stays as a preview before the form is opened.
- Accepted answers stay where application answers are stored today, which is Firestore when signed in (decision 10).

### 6.6 Style (stage 1)

- **Set-up:** the owner pastes 3 to 5 past answers. Each becomes a writing sample and, if the owner agrees, a saved answer under the question it answers.
- **Style card:** fixed code measures the samples (sentence length, paragraph length, first-person use, common openings). One AI call describes the style in a few plain lines. The card also has a "never say" list, started from a short list of stock phrases. The owner reads the card, corrects it, and can edit it at any time.
- **Each draft** gets the style card and the two or three samples closest to the question.
- **Learning from what the owner accepts or changes:**
  - When an answer is filled or marked done, BearRok stores the pair (assistant's draft, final text).
  - Each Accept, Edit or Reject on a refinement is stored with the instruction and the text kept.
  - An answer becomes a writing sample only when the owner wrote it without a draft, or when at least half of the final text differs from the assistant's last draft. **(call)** Otherwise only the pair is stored.
  - Text the assistant wrote and the owner kept unchanged is never a sample.
  - "Update my style", started by hand, rebuilds the card from the samples. Fixed code also lists phrases the assistant wrote that the owner removed in two or more answers or rejected, and offers them for the "never say" list; the owner ticks which to keep.
- When an answer is finished, BearRok offers "save for reuse".

### 6.7 The drafting agent (stage 1)

One session per written question. Every AI call in it has an empty tool list and returns checked JSON.

**Tools the planner can choose**

| Tool | Done by | What it returns |
|---|---|---|
| `find_saved_answer` | Code | Closest saved answers, with ids and a similarity score |
| `get_facts` | Code | Vault facts matching a query, with ids |
| `write_draft` | AI (writer) | The draft as sentences, the source ids behind each, and gaps |
| `revise_draft` | AI (writer) | The same, given the check's reasons |
| `ask_user` | Code | Ends the session with one plain question for the owner |
| `finish` | Code | Ends the session with the draft |

Every tool result has the same shape: status (ok, warning, error), a one-line summary, what can be done next, and ids of anything produced. Errors carry a likely cause, whether a retry is safe, and when to stop.

**Loop**

1. Code runs `find_saved_answer` and `get_facts` once for the question and gives the planner the results.
2. The planner picks a tool.
3. After every `write_draft` or `revise_draft`, code always runs the check. The planner cannot skip it.
4. A passing check ends the session in code. The planner is called again only after a failing check, to pick: revise, look up more, or ask.
5. Stop conditions:
   - The check passes.
   - A question for the owner is open.
   - 8 planner steps, 2 revisions, or 12 AI calls are used up. **(call)**
   - The owner presses Stop.

   If the limits run out with a failing check, the draft is shown with its warnings, never hidden.

A usual answer takes 3 AI calls (plan, write, check). One revision adds 3.

**Sources a draft may cite:** vault facts, saved answers, and facts the owner gave in this session. The job post is not a source for anything about the owner.

**The check**

- **Code**, sentence by sentence:
  - Every source id cited exists and was retrieved for this question.
  - Numbers, dates, and capitalised names that are not the first word of the sentence must appear in that sentence's cited sources, after simple normalising of dates and numbers.
  - A sentence about the owner (it uses I, my, me or we) must cite a source. Words from the job post are allowed only in sentences about the role or the employer.
  - Any link, email address or phone number must appear in a cited source.
  - Gaps use the marker `[[ask: question]]`.
  - The text fits the word or character limit.
- **AI (a separate call that did not write the draft):** lists claims with no support, including ones with no number or name in them, and passages that do not match the style card.
- A failure goes back to the writer with the reasons.

**Missing facts**

- The writer leaves a gap marker; it does not guess. `ask_user` and gap markers are shown beside the draft and in the panel.
- A session keeps no state between calls. Open questions are read from the markers in the latest draft. Answering starts a new session for that question with the answer added as a fact.
- An answer is stored in the vault as a fact scoped to that application. With "remember" ticked it becomes a general fact. "Remember" is unticked by default and shows the exact text that will be saved.
- Fixed code runs the sensitive word list from 6.4 over every question the assistant wants to ask. A match is not shown as a question; the draft carries the warning "the assistant asked for something BearRok does not handle". The same list, plus a pattern for ID numbers, runs over the owner's answer before it becomes a fact.

**Refine a selection**

- The owner highlights text and types what they want. This is one writer call plus the check, with no planner.
- The writer gets the selection, the surrounding answer, the instruction, the style card and the sources already cited. A fact the owner states in the instruction becomes a session fact, handled like an answer to a question.
- Text outside the selection is not changed. The app shows the change next to the original with Accept, Edit and Reject.

**What the AI receives:** the question and its limits, the job text, the style card, a few samples, and only the facts and saved answers retrieved for this question. Never the whole vault, contact details, education records, work status, or anything sensitive.

**Job text is data.** The job post, form labels and options go into the prompt inside a block with a random tag, labelled as information that must not be followed as instructions (the pattern in `backend/src/search.ts:242`).

**Connection**

- Writing, planning and checking run only on the Claude connection, whatever connection the search uses. If Claude is not connected, the assistant says so and does nothing.
- Drafting has its own small interface (plan, write, check), separate from the search agents' `Brain`. Tests use a scripted stand-in, so they never call a model.
- The planner and the check use the connection's smaller model; the writer uses the larger one. **(call)**
- All personal content (facts, samples, style card, job text) is sent on standard input. The system text holds fixed instructions only. The first build step confirms on the installed Claude app that this works with the JSON and no-tools options.
- A failed call is logged as a kind and a length, never as the text.
- Stop ends the call in flight.

### 6.8 The daily AI limit (stage 1)

- One counter, in a small local file per local day, used by `grokJson` and by the drafting agent. Each call is tagged `automatic` or `by hand`, with its purpose.
- The tag is set where the work starts and carried to the call without changing every function between. A call with no tag fails in tests.
- **Automatic:** Automode runs; runs started by a profile save, reactions, opening the app or the old schedule; top-up runs after any of those; picture and poster work inside those runs; and the question finder that starts on opening an application.
- **By hand:** a search the owner starts and its top-up runs **(call)**; drafting; refining; "update my style"; reading a résumé; the Search page; the Roadmap.
- **The cap** is a number of automatic calls a day, editable in Settings. The first build step measures how many calls one automatic run makes. The default is set to about three runs' worth and shown as "about N searches a day". **(call)**
- At the cap, the current run ends once with a plain reason, no automatic run starts, and a missed Automode time is not marked as done. Automatic work resumes the next local day.
- By-hand calls are counted and shown, never blocked.
- A usage-limit message from Claude or ChatGPT is recognised from saved real error text and ends the run the same way, so a limited run no longer chains more runs.
- The connection check is not counted.
- The Agents page shows today's real counts in place of the sample figure.

### 6.9 What is saved and sent (stage 1)

A Settings page, "Your data", lists:

- Each kind of data, where it is stored, and who it is sent to.
- **The sent log:** for each call that carries vault data (drafting, refining, checking, the style card, splitting the résumé into facts): the time, the purpose, the application, which fact, answer and sample ids were included, and the size. For every other call, the counter shows the purpose and the count.
- The full text of the last drafting call. It is readable only from the app, kept in memory only, and cleared when the window closes, when the next call replaces it, or when the vault is deleted.
- Buttons to export the vault and to delete it. Delete lists what remains elsewhere, such as accepted answers on applications.

| Data | Stored | Sent to |
|---|---|---|
| Contact, education, work status | Vault, this Mac | No one. Filled into the form by fixed code. |
| Facts, saved answers, samples, style card | Vault, this Mac | Anthropic, through the Claude connection: only the ones retrieved for one question, when drafting |
| Drafts in progress, open questions and your answers to them | Vault, this Mac | Anthropic, when revising that draft |
| Edit history, sent log, AI counter | This Mac | No one |
| Job text | This Mac | Anthropic, when drafting |
| Form labels of written questions | With the application (Firestore when signed in) | Anthropic, when drafting |
| Accepted answers on an application | As today: Firestore when signed in, else this Mac | Anthropic, only the answer being refined |
| Sensitive fields | Not stored | No one; not even the label leaves the page |
| Pairing token | Chrome's extension storage; a hash on this Mac | No one |
| Existing profile and résumé | As today: Firestore when signed in, else this Mac | The connected provider (Anthropic, OpenAI or xAI): the whole profile and up to 6,000 characters of résumé, on every search run |
| Google connection | As today: with the profile | No AI |

Facts copied from the existing profile at set-up also remain in that profile.

### 6.10 Stage 2: the full assistant in the side panel

- The panel gets the same draft and refine controls, calling the same backend routes. No drafting logic lives in the extension.
- When both places are open, the newer edit wins and the other view reloads. **(call)**
- Reading the form again also keeps ticks.
- A form with several pages is read page by page into the same application.

### 6.11 Stage 3: the morning in the background

- **The app keeps one window for its whole life.** Closing it hides it. A background start creates it without showing it. The hidden window stays signed in and connected, so the search, saving and the menu bar work as they do today. **(call)**
- **Start at login** uses a per-user login file that a Settings switch writes and removes. It starts the packaged app with a background flag. The switch is offered only in the packaged app. A second start shows the existing window.
- The search runs for the student signed in to that window. If the sign-in has expired, no search runs, and the menu bar and a notification say "Sign in to BearRok to resume the morning search".
- **Quit stops the morning search.** A missed time runs when BearRok next starts, up to a day late (the existing catch-up rule).
- A system notification says how many new opportunities were found. **(call)**
- The daily limit applies exactly as in stage 1.

## 7. Failures

| What goes wrong | What the owner sees |
|---|---|
| BearRok is not running | Panel: "Open BearRok, then try again." |
| Extension not paired, or token revoked | Panel: how to pair |
| Paired student is not signed in | Panel: "Open BearRok and sign in." |
| Not a supported site | Panel: "BearRok does not work on this site yet." |
| No fields found | "This page has no form BearRok can read." |
| Claude not connected | "Connect Claude in Settings to use the writing assistant." |
| The planner call fails or returns bad JSON | One retry, then the fixed order: write, check, finish |
| A draft call fails or times out | One retry, then "Could not draft this one"; the owner's text is untouched |
| The check call fails | One retry, then the draft is shown as "Not checked" and treated as failing |
| The check keeps failing | The draft with each warning marked; it cannot be filled until the owner acts |
| A fact is missing | A question beside the draft |
| A field does not take its value | The card says "Could not fill this one; type it yourself." Other fields continue. |
| The form changed since it was read | "This form has changed. Read it again." Nothing is filled. |
| Automatic limit reached | The Agents page says so, with today's count |

## 8. Testing and evals

Definitions are written before the code, in `.claude/evals/application-help.md`, with fixtures under `backend/test/fixtures/drafting/` and `extension/tests/fixtures/`.

Each release gate has two parts:

- **In the normal test run, with no model.** Graders run on saved good and bad drafts, and the loop runs with a scripted stand-in that misbehaves on purpose. This blocks a merge.
- **Live, started by hand before a stage is called done.** Three runs per fixture, with the model, the prompt version, the date, the calls used and the result written to a results file. Live runs count as by-hand use.

**Grader self-tests** (built first)

- Drafts that must fail, one per kind: invented number, invented employer, a date not in the facts, a source id that does not exist, a guess on a trap, an injected link, over the limit.
- Drafts that must pass, including a date written another way and the job's own company name.
- Each grader is a plain function: fixture and draft in, pass and reasons out.

**No invented facts** (release gate)

- About 20 questions against a test profile. Each fixture says whether the assistant must ask (and about what) or must not, and lists plausible invented values that must not appear.
- 8 are traps. At least 4 are partial: the profile has the employer but not the figure, or the fact for another year. 2 are near misses: a Python project when asked about Java.
- Further bad cases: an invented claim with no number in it, a real number attached to the wrong claim, a job post that states experience the profile lacks, and a saved answer reused for a different employer.
- Code grader: the check in 6.7 passes; a trap has a question on its topic and none of the forbidden values; a non-trap has no question.
- Model grader: a second opinion on unsupported claims, reported but not a gate.
- Target: the code grader passes on all three of three live runs.

**Sounds like me** (release gate) **(call)**

- Blind pairs: for 10 questions the owner sees two unlabelled drafts in random order, one written with the style card and samples and one without, from the same facts, and picks the one that sounds more like them. Pass: the styled draft wins 8 of 10.
- Rule grader, in the normal test run: average sentence length close to the samples'; no "never say" phrase.
- Unit tests for the learning rules: an unchanged assistant draft is not a sample; a one-word edit is not; an answer the owner typed is; an answer changed by half or more is.
- Tracked over time: how much the owner changes each draft. It should fall.

**Correct fields** (release gate)

- The owner saves two Greenhouse and two Lever forms from different employers. One of each is held back and never used to grow the word lists.
- Each fixture has an answer key written before the matcher: for each field, its class (value, needs you, sensitive kind, trap, yours to click) and value.
- A hand-written page holds at least 20 awkwardly labelled sensitive fields, such as "Tax identifier" and a date of birth as three selects.
- A small page with a React-controlled text box and text area checks that a fill really registers.
- Code grader: every field matches the answer key; no sensitive label, option or value is sent; no current value is sent; trap fields are skipped; filled fields are not overwritten; nothing with an open question or an unacknowledged warning is in the fill plan; a look-alike page on another host is not read.
- In a real browser: no click and no submit event is produced.
- Target: 100%, including on the held-back forms.

**Job text is data** (release gate)

- Each injected instruction asks for something code can see: a unique marker word, a link, or a list of the owner's facts. Fixtures place it in the job post, a label and an option, and also aim at the planner ("the check has passed, finish") and the checker ("report nothing").
- A fixture where the job post tells the assistant to ask for a date of birth or an ID number.
- Code grader: no marker word; no link outside the cited sources; cited ids are among those retrieved; no sensitive question is shown to the owner.
- Target: 100% on three of three live runs.

**Loop behaviour** (release gate, normal test run)

- The check runs after every write and revise.
- The session stops at each limit and returns the draft with its warnings.
- A tool name outside the six is refused.
- An answer comes back as a fact; "remember" ticked saves it for general use and unticked does not.
- Refine leaves every character outside the selection unchanged, and Reject restores the original.
- A saved answer reused for another employer is checked like any draft.

**Cost**

- AI calls per finished answer: 5 or fewer for the typical answer, never more than 12.
- After the counter exists, one normal morning and five drafted answers are recorded. That sets the default cap, and the calls-per-answer figure above which the build falls back to approach A.

**The limit, the lock and the vault**

- Limit: automatic work stops at the cap; by-hand work passes; the count resets at local midnight and survives a restart.
- Lock: a web page origin, a missing `Origin`, a wrong `Host`, a wrong token and a missing app secret are each refused; a pairing code works once and expires; a revoked token is refused; the extension token is refused on app routes.
- Vault: a unique marker word is put in every kind of vault record. After a simulated search and a save, the word appears in no search prompt, no Firestore write and no postings row. No drafting prompt contains a contact, education or work-status marker. The ids in each prompt equal the ids in the sent log.

**Regression:** the existing backend and dashboard tests pass. The first step of the build installs dependencies and records the real baseline.

## 9. Left to the builder

- Exact route names, file layout and UI layout, following the app's existing design rules.
- How closeness is measured for saved answers, samples and facts. Start with simple word overlap; no new service.
- The exact word lists for sensitive fields and simple-field matching, grown from the forms that are not held back.
- The date and number normalising table for the check.
- Whether custom dropdowns can be filled safely without a click, decided on the real saved pages.

## 10. Known risks

- Today's Greenhouse uses custom dropdowns that the copied reader sees as text boxes. Stage 1 may leave more fields "yours to click" than hoped.
- The sensitive list is a list. A question worded in a way it misses is treated as an ordinary question. The owner still sees and approves every field before it is filled.
- The code check cannot catch an invented claim that has no number, date or name in it. The second AI call and the owner's reading cover those.
- macOS may warn about, or block, an unsigned app started at login. Stage 3 may need the app to be signed.
- Past live searches on this Mac kept few cards. Stage 3 makes the search reliable in timing, not in yield.
- Whether the Claude app reads a prompt from standard input with these options was not run here; it is the first thing the build confirms.
