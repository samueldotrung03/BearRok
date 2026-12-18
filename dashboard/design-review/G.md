# Task G — Agents (`/agents`)

Judged from the code on `ao/dev/you-are-the-4/agents-atelier`. The manager’s browser gate on `9627632` (light and dark, 390 and 1440, 200% text, reduced motion, reduced transparency, more contrast) found no overflow, no undersized control, and no type under 11px. Two failures from that pass are fixed below. This worker still did not run a browser, `design-check`, or `verify.mjs`. 768 and 1024, a full keyboard round trip, focus return, and the Electron window stay unchecked.

Dialog button lines changed: none. Labels stay Close, Save, Stop the search, Save and run a search, Run now, Stop search, Retry, Send to master agent, Run with this brief.

## What changed

The live map, tell bar, history, connect-first state, and agent settings sit on atelier paper (`--surface`, `--line`) with ink text. The page no longer loads Geist. Section titles are Inter at app density. Grok bots keep their shapes; fills are sepia (master, presenter), lapis (manager), ink-2 (worker) and ink (validator), with eyes in `--canvas`.

One solid lapis control on the live screen: Run now or Stop search. Connect Claude, ChatGPT or Grok is the lapis action on the no-model screen. Send, suggestion chips, and Retry stay paper. In Agent settings only the footer Save is lapis; Save and run a search and Stop the search stay outlined.

The detail popover stays the existing portaled tooltip (hover, focus, Enter, Escape, `role="tooltip"`). It is paper with `--shadow-lift`. Kit `GlassPopover` would hide the trigger and open on click, so it is not used. Kit glass is not added: the hero is an opaque reading surface, and a kit dialog would replace the native `<dialog>`.

Status is not colour alone. Map rings: queued and skipped dashed, running solid, done a double ring, failed solid plus a “!” mark, timed out dotted. Result shafts are dashed; an active shaft animates unless reduced motion is on, when it becomes a solid line. History pills and banners keep their words and icons.

Phone width (`max-width: 639px`) raises buttons, chips, the tell field, settings controls, the history filter, the match slider thumb, and the close control to at least 44px. Desktop controls stay at least 28px. The minimum-match track stays 6px; the thumb and the input’s hit height are 28px, 44px on a phone.

## Screens

### Connect a model first / backend offline

Paper hero, lapis-pale plug tile, ink title and the existing honest paragraph. The connect link is the one lapis action. Offline has no action, only the explanation. Empty of agents by design.

### Checking your models

The page frame and the “Checking your models” status pill. No extra spinner was added.

### Live map

Canvas and paper. Goal, layer bands, group boxes, bots, assignment and result arrows, and Your feed stay in the same structure. States still in the component: no run yet, connecting skeleton (`--surface-3`), running, partly failed, failed, stopped, reconnecting (map dimmed, run actions disabled, banner with words and an icon), error with Retry, overflow scroll inside a group, reduced motion (static arrows, active shaft solid). Popover opens from hover, focus, and Enter, and closes on leave (unless focused), blur, and Escape.

### Tell your agents

Paper field. Send is a paper button, not a second lapis. Quiet and warn status text stays, warn in sepia with the existing words. Suggestion chips are paper and at least 28px, 44px on a phone. Keyboard focus draws a 2px lapis outline on the field (`:focus-within`) and on the input (`:focus-visible`). The input’s resting `outline: none` had been hiding the app ring.

### Run history

Paper rows. Loading skeleton, empty, error with Retry, a list, a failed row, and the outline of each agent’s outcome are unchanged in behaviour. Outcome pills use a word plus ink, sepia, or danger.

### Agent settings

Native dialog, opaque paper, scrim backdrop (opaque canvas when transparency is reduced). States: loading, ready, saving (“Saving…”), saved (closes), error in `--danger` with the existing sentence, no model still blocked by the page, automode, kinds, minimum match, find at least. Footer order stays Close then Save. Backdrop click and Escape still close it.

### Pieces not mounted on `/agents` today

Funnel, usage and memory, the old run graph, the team picture, node detail, and the standing-instruction brief card lost their hex and white utilities. Dropped counts use danger plus the minus and the reason words. Kept versus dropped uses a check or an x, not green versus red alone. Bars use lapis, sepia, ink, and danger.

## Gate

| Gate | From the code | Not checked here |
|---|---|---|
| G1 | Text uses ink, ink-2, ink-3, brand-text, sepia, or danger on surface, canvas, or their pale tints. No translucent text fills. | Token pairs and text over the scene. `design-check` not run. |
| G2 | Named controls are at least 28px tall, and at least 44px under 640px, including the match thumb. Map nodes are taller than 44px because of the 52px ring. | Measured in a browser. |
| G3 | No `font-size` or `text-[Npx]` under 11px in these files. | 200% zoom. |
| G4 | Existing reduced-motion rules stop pulses, bot motion, and arrow dash. An active arrow becomes a solid stroke. Dialog backdrop has no blur. | Emulated in a browser. |
| G5 | Surfaces are opaque paper. Reduced transparency turns the dialog scrim into canvas and drops the scroll fades. More contrast uses `--line-strong` on the hero, map, dialog, buttons, and history rows. The sepia stripe inside the hero is gone; it read as a stray edge in the browser gate. | Re-check after this fix. The manager had already emulated both preferences on `9627632`. |
| G6 | Owned CSS and TSX have no hex, `rgb()`, or `hsl()`. `white-space` remains. Bot fills and UI colours are tokens. | Dark theme screenshot. |
| G7 | Rings, arrow dash, pills, banners, and verdict marks each have a shape, a word, or an icon as well as a colour. Running and timed out share sepia and differ by solid versus dotted. | Read on screen. |
| G8 | Dialog is native (`Escape`, focus return is the platform’s). Popover keeps Enter and Escape. Buttons are in source order. The tell field uses a 2px lapis outline on `:focus-within` and on the input’s `:focus-visible`, the same weight as the app ring. | Re-check the tell field by keyboard. The rest of a keyboard-only pass is still open. |
| G9 | Connect icon and bot eyes are decorative (`aria-hidden`). Nodes, settings, and history controls keep their names. The hero has no decorative edge. | Accessibility tree. |
| G10 | Title is “Agent settings”. Buttons are verbs. Close is first, Save is last. Stop the search is not the footer default. No Yes, No, or OK. | Opened in a browser. |
| G11 | Map columns: one per manager from 1024, two from 768 down, one column under 768 with a single arrow between bands. Page frame is `Page`. | Screenshots and the Electron window. |
| G12 | Empty, loading, error, and done exist for the live map, history, tell status, and settings, with the note beside the control. One lapis action per screen as above. | Triggered in a browser. |

## Files that can leave `design-pending.json`

No colour literal and no type under 11px, from a source read (not from `design-check`):

- `src/pages/Agents.tsx`
- `src/styles/agents.css`
- `src/styles/match.css` (not listed in pending; already token-based, thumb size updated)
- `src/components/agents/AgentSettings.tsx`
- `src/components/agents/AnimatedNumber.tsx`
- `src/components/agents/Funnel.tsx`
- `src/components/agents/GrokBot.tsx`
- `src/components/agents/MinimumMatch.tsx`
- `src/components/agents/NodeDetail.tsx`
- `src/components/agents/RunGraph.tsx`
- `src/components/agents/TeamMap.tsx`
- `src/components/agents/TellAgents.tsx`
- `src/components/agents/UsageMemory.tsx`
- `src/components/agents/live/LiveBoard.tsx`
- `src/components/agents/live/LiveMap.tsx`
- `src/components/agents/live/RunHistory.tsx`

`scripts/design-pending.json` was not edited.
