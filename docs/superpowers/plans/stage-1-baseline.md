# Stage 1 baseline

Recorded on 2026-12-26, on branch `feat/application-help-stage-1` at commit
`cbcd7a7`, before any stage 1 code change.

Tools on this Mac: Node 24.21.0, npm 11.19.0, Claude app 2.1.358.

## Tests and type check

Each folder was run with `npm ci`, then `npm test`, then `npm run typecheck`.

| Folder | Tests | Pass | Fail | Skip | Type check |
|---|---|---|---|---|---|
| `backend/` | 324 | 323 | 0 | 1 | passed |
| `dashboard/` | 628 (in 79 files) | 628 | 0 | 0 | passed |

The one skipped backend test is `migration: on a copy of the real store, with
legacy saves added, nothing saved is lost`. It says `no copied store in
backend/.data`, so it did not run here.

Seen during install, and left as it was:

- `backend/`: npm reports 2 known weaknesses in packages (1 low, 1 high).
  `dashboard/` reports none.
- Both folders: npm warns that some packages have install scripts that are not
  yet on the allowed list.

## Claude app: prompt on standard input

The Claude app accepts the prompt on standard input with the options stage 1
needs. One real call was made, from an empty temporary folder:

```bash
printf 'Reply with the word ok.' | claude -p --system-prompt 'Answer from the information given. You have no tools.' --output-format json --json-schema '{"type":"object","properties":{"word":{"type":"string"}},"required":["word"]}' --model claude-sonnet-5-5 --tools '' --setting-sources '' --strict-mcp-config --no-session-persistence
```

It ended with exit code 0 and nothing on standard error. The reply is one JSON
object. These are the parts the build can use (other fields are left out):

```json
{
  "type": "result",
  "subtype": "success",
  "is_error": false,
  "api_error_status": null,
  "num_turns": 2,
  "stop_reason": "tool_use",
  "terminal_reason": "completed",
  "result": "{\"word\":\"ok\"}",
  "structured_output": { "word": "ok" },
  "permission_denials": [],
  "duration_ms": 1036,
  "total_cost_usd": 0.00584,
  "usage": { "input_tokens": 2, "cache_creation_input_tokens": 1329, "cache_read_input_tokens": 0, "output_tokens": 52 },
  "modelUsage": { "claude-sonnet-5-5": { "costBasis": "list" } }
}
```

Note: `num_turns` is 2 and `stop_reason` is `tool_use` even with an empty tool
list, because the app returns the structured answer through a step of its own.
Code that reads the reply should not treat either value as a failure.
