# Backend: the Grok agent system

Owner: A. TypeScript on Node 24+, no build step.

## Agent system

```
cd backend
npm install
npm run dev        # then open http://localhost:8787/
npm test
```

- **http://localhost:8787/** is an animated view of one run: the master agent reads the student and commands the search managers, the managers send out a fleet of workers, validation agents check every result, and the presentation manager delivers the feed.
- **http://localhost:8787/console** is a testing console with the student profile, memory, and the feed with like, dislike and save.

The design, the data model and what is and is not built are in [`AGENT_SYSTEM.md`](AGENT_SYSTEM.md). Code is in `src/agents/`:

| File | What it holds |
|---|---|
| `system.ts` | One student's state, the triggers that start a run on their own, and the run itself |
| `fleet.ts` | Worker job queue: concurrency cap, budgets, one retry, shared dedupe |
| `scoring.ts` | Memory, feed ranking, and how search manager slots are split over categories |
| `brain.ts` | What each agent level must do. `simBrain.ts` does it with rules over `catalog.ts` (invented postings); `grokBrain.ts` does it with live Grok calls |
| `api.ts` | HTTP API and the live event stream under `/api/students/demo/` |

Without `XAI_API_KEY` the agents are simulated on sample data, and the pages say so. With the key in `.env` the same system runs on Grok. The live path has not been run against a real key yet; `npm run grok:check` tests the account first.

## Earlier prototype: request-driven search for clubs and events

The rest of this file describes the first version, which is still served under `/api/searches`.

```
cd backend
npm install
npm run dev        # http://localhost:8787
npm test
```

With no configuration it runs in **prepared** mode: the rule-based coordinator and the two records in
`fixtures/prepared.json`, stored in `.data/store.json`. Copy `.env.example` to `.env` to switch on:

| Setting | Effect |
|---|---|
| `XAI_API_KEY` | Live search. Coordinator, search workers and validator all call Grok (`/v1/responses`, `web_search` tool, JSON-schema output). Run `npm run grok:check` first to confirm the account supports it. |
| `FIREBASE_SERVICE_ACCOUNT` | Path to the service account JSON. Searches and results are written to Firestore instead of the local file. |

## What happens to a request

1. **Coordinate** (`src/coordinator.ts`). The request becomes one brief per worker, with requirements kept apart from preferences and each constraint attached to the type it was said about. At most one follow-up question, only when the answer changes a search.
2. **Discover** (`src/workers.ts`). One worker per type runs in parallel. Each candidate carries the quote and URL behind every claim. One worker failing does not fail the search.
3. **Validate** (`src/validate.ts`, `src/workers.ts`).
   - Repeat announcements are merged into one record; the other pages go to `alsoSeenAt`.
   - A schedule, date or deadline with no quote behind it is set to null.
   - Live only: a second Grok pass opens the organizer page and corrects or rejects the lead.
   - Events that are past, outside the requested dates, or closed are dropped. Event date and registration deadline are never copied into each other; conflicts go to `uncertainties`.
   - Live only: the sign-up link is fetched. Dead links are dropped; pages that block bots are kept and flagged.
4. **Store** (`src/store/`). The search document is updated at every stage; results are saved when validation ends.

## API for the dashboard

All responses are JSON. CORS is open. Types are in `src/types.ts` (zod schemas, importable).

| Call | Body | Returns |
|---|---|---|
| `POST /api/searches` | `{ "request": "...", "mode": "auto" \| "prepared" \| "live" }` (`mode` optional) | `201 { search, opportunities: [] }` |
| `POST /api/searches/:id/follow-up` | `{ "answer": "..." }` (empty string skips the question) | `{ search, opportunities: [] }` |
| `GET /api/searches/:id` | | `{ search, opportunities }` Poll this about once a second. |
| `GET /api/searches` | | `{ searches }` latest 20 |
| `GET /api/health` | | `{ ok, store, live, model }` |
| `GET /api/ai/usage` | | `{ day, automatic, byHand, byPurpose, cap, capReached }` today's model calls |
| `PUT /api/ai/usage` | `{ "cap": 150 }` (1 to 5000 automatic calls a day) | the same as the `GET` |

Errors are `{ "error": "message" }` with 400, 404 or 409, and 429 when work the app sent on its own (`"auto": true` in the body) is refused at the daily cap.

### Search states (`search.status`)

| Status | Show |
|---|---|
| `scoping` | Reading the request. |
| `needs_follow_up` | `search.summary` and `search.followUp.question`. Send the answer to `/follow-up`. |
| `searching` | Progress per worker from `search.workers[]`: `type`, `status` (`pending`, `running`, `done`, `failed`), `candidateCount`. |
| `validating` | Checking candidates against organizer pages. |
| `complete` | Cards from `opportunities`. |
| `empty` | Nothing passed validation. Not an error. |
| `failed` | `search.error`. |

`search.origin` is `prepared` or `live` and every opportunity repeats it. Label prepared results on screen.

### Card fields

A full response for the demo request is in `fixtures/example-response.json`.

Both types: `title`, `type`, `organizer`, `sourceUrl`, `actionUrl`, `format` (`online`, `in_person`, `hybrid`), `location`, `fitExplanation`, `lastCheckedAt`, `evidence[]` (`field`, `quote`, `url`), `unknowns[]`, `uncertainties[]`, `alsoSeenAt[]`, `linkCheck`.

- Club: `club.meetingSchedule`, `club.membershipIntake`, `club.acceptingMembers`. `event` is null.
- Event: `event.startTime`, `event.endTime`, `event.timeZone`, `event.registrationDeadline`, `event.registrationOpen`. `club` is null.

Any field can be null. `unknowns` lists the important missing ones with display text, for example
`{ "field": "registrationDeadline", "label": "Registration deadline unknown" }`. Show those labels rather than hiding the row.

### Firestore layout

`searches/{id}` holds the search document. `searches/{id}/opportunities/{oppId}` holds one document per card, same shapes as the API.

## Still placeholders

- `fixtures/prepared.json` holds two invented records on `example.org`. Replace them with the real club and event once C has checked them by hand.
- The Grok calls follow the xAI docs but have not run against a real key yet.
