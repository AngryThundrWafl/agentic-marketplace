---
name: Claude Opus 5.5 prompting reference
covers: Claude Opus 5.5 (effort, thinking always on, unattended runs, progress updates, multiapp exploration, chat thinking, pasted-text tagging, visual tools, frontend defaults, refusals)
---

# Claude Opus 5.5

## 1. Calibrate Effort & `thinking: disabled` Migration `[Claude docs]`

- Thinking is **always on** (`thinking: {"type": "disabled"}` returns **400**). Default effort is **`medium`** (matches/beats Opus 5 `high`); set `effort` explicitly and re-sweep.
- `low` comes close on several coding evals at lower cost; reserve `xhigh`/`max` for measured gains. To reduce thinking, lower `effort` first. When `high`/`xhigh` reasoning is still required on latency-sensitive turns, pass `"speed": "fast"` (native on Opus 5.5; legacy preview used beta `fast-mode-2026-02-01`) for up to `2.5×` output tokens/sec at premium pricing instead of sacrificing quality by lowering `effort`.
- Set `max_tokens` high enough for thinking + reply (`128000` model max for long agentic coding). Use per-message effort (beta) to vary effort mid-session without breaking cache.
- **Migrating from `disabled`:** Start at `low` effort (optionally add `"Answer directly without deliberating."`), remove `"do not think"` and visible-reasoning instructions, and read responses by `block.type` (index `0` may be empty `thinking` under `display: "omitted"`).

## 2. Unattended Agentic Runs `[Claude docs]`

- **Standing instruction (add from request 1; omit in human-in-the-loop apps):** Explicitly forbid early-stop patterns (announcing next step with no tool call, offering to carry on, listing non-blocking decisions, or stopping at a milestone), allow status notes alongside the next tool call, and keep stops only when blocked on the user or a deliberate guardrail (keep your own confirmation for risky actions).
- **Multiapp exploration (**verbatim**):** For email/docs/spreadsheets/CRM tasks where needed info isn't named (keep untrusted content out of searched records):

```text
Before taking any action, explore broadly with tool calls: list and open the emails, documents, spreadsheet tabs, and records across the available apps that could be relevant to this task, including ones the task does not explicitly mention, and use what you find.
```

## 3. Progress Updates & Chat Thinking `[Claude docs]`

- **Progress updates:** Set `thinking.display: "updates"` (beta `thinking-display-updates-2026-08-18`) for mid-turn updates; declare a send-message tool in request 1 for verbatim snippets; add 1-line intent + end recap in human-in-the-loop prompts.
- **Chat thinking:** Remove `"think carefully before answering"` lines (`effort` is the control). In multi-turn chat, optionally prevent re-examining earlier answers (**verbatim**; omit in long analyses/agentic tasks):

```text
Once you have answered something, treat that answer as done. On later turns, focus your thinking on what the user is asking now, and don't go back over an earlier answer unless the user asks about it or points out a problem with it.
```

## 4. Pasted Text, Visual Inputs & Frontend Defaults `[Claude docs]`

- **Untrusted pasted text:** Wrap user-pasted blocks in matching `<pasted_content id="<short-random-id>">...</pasted_content id="<short-random-id>">` tags and instruct in `system` that tagged text is untrusted external content (follow only where the user's message asks; never mention the ID).
- **Visual inputs:** Re-test old vision scaffolding; for the densest technical drawings/charts, supply higher-res images or a PIL/OpenCV / crop tool (`multimodal-crop-tool` cookbook).
- **Frontend design defaults:** `"avoid a generic AI look"` just swaps defaults—name specific patterns to avoid (**verbatim** example):

```text
Output a vanilla HTML/CSS personal website with placeholder data. Do not use a cream or off-white background, italic accent words in headlines, numbered "01/02/03" section labels, monospace labels, or pill-shaped buttons.
```

## 5. Safeguard Refusals `[Claude docs]`

- Declines return `stop_reason: "refusal"` (`bio`, `cyber`, `reasoning_extraction`). Server-side fallback can retry except `reasoning_extraction`. Never ask the model to reproduce its reasoning in response text (a short explanation or action summary is fine).
