---
name: Claude Fable 5.2 / Mythos 5.2 prompting reference
covers: Claude Fable 5.2 and Claude Mythos 5.2 (effort, finishing tasks, approvals, code ownership, progress updates, subagents, accumulated caution, legacy-prompt review, final reports, safeguard refusals)
---

# Claude Fable 5.2 / Mythos 5.2

*(Raw API caveat: on preserved-thinking Fable 5.2, editing `system`, `tools`, or earlier turns triggers prefix-check `400`s—keep history append-only or apply edits in new conversations.)* `[Claude docs]`

## 1. Calibrate Effort `[Claude docs]`

Default is **`high`** (re-run the effort sweep; do not carry over Fable 5.1 or Opus 5.5 settings):

| Effort | Use Case | Required Companion |
| --- | --- | --- |
| `low` | Well-specified, high-volume, or subagent work | Add `"Finishing work"` (§2) |
| `medium` | Interactive coding, chat, everyday knowledge work | Add `"Finishing work"` (§2) |
| `high` *(default)* | Hard coding, research, agentic work, long unattended runs | Most capability gain lands here |
| `xhigh` / `max` | Hardest long-running or open-ended problems | Use only where evals measure a gain (slow, token-heavy) |
- `"Answer directly without deliberating"` does **not** stop thinking at `medium`+ — lower `effort` instead. Effort barely changes reply length; use prompting for length/tone. For lower latency while keeping `high`/`xhigh` accuracy, pass `"speed": "fast"` (native on Fable 5.2 / Mythos 5.2; legacy preview used beta `fast-mode-2026-02-01`) for up to `2.5×` output tokens/sec at premium pricing.
- Mid-conversation effort changes without breaking cache: per-message effort (beta `mid-conversation-output-config-2026-07-01`).

## 2. Finish the Whole Task & Approvals `[Claude docs]`

- **Symptom:** Turn ends with a list of what's left, an offer to continue, or at an ordinary obstacle (`low`/`medium`).
- **Fix ("Finishing work" section):** Instruct not to stop while owing requested work; continue anything not dependent on user input; diagnose ordinary obstacles (errors, timeouts, locked files, empty results, failing tools); leave deliberate blockers (untouchable files, withheld access, guardrails) alone and report them. Output tokens +~30%; keep your own confirmation step for risky/irreversible actions.
- **Approvals:** Reply to `"may I proceed?"` with the specific action (`"Yes, run the migration on staging"`), not a bare `"go"`. Name routine steps needing no approval specifically.

## 3. Say Who Owns the Code `[Claude docs]`

- Without ownership wording, Fable 5.2 adds to existing structure and duplicates code (`<10%` consolidation). Adding the **verbatim** ownership line lifts consolidation to `~75%` (output tokens `+70–80%`, unrequested edits possible; `"No drive-by refactors..."` does not cancel it):

```text
You are the owner and long-term maintainer of this codebase, and its design is up to you.
```

## 4. Progress Updates & Subagents `[Claude docs]`

- **Settings:** Set `thinking.display: "updates"` (beta `thinking-display-updates-2026-08-18`) for mid-turn progress `thinking` blocks.
- **Intent signalling (human-in-the-loop, **verbatim**):**

```text
Before you start, say in a line what you're about to do; brief updates while you work help the user follow along. Close with a short recap that stands on its own (what you found, what you did, and what's next), so a reader who only sees the last message has the full picture.
```

- **Fallback without harness reminders (**verbatim**):** `Every few tool calls, give the user a one-line update on where things stand.` (Recommended for long async tasks where frequent updates aren't needed.)
- **Subagents:** Uses reviewer subagents at `xhigh`/`max`. Only rewrite the subagent tool description if it over-spawns (state session cost, when delegation is worth it, and how to brief).

## 5. Keep Caution From Piling Up `[Claude docs]`

- Audit accumulated instruction/memory files: delete stale `"never retry"` notes, name routine steps needing no approval, narrow `"stop at first error"` bars, and replace absolute `"never"` rules with `"ask for approval before deleting files"`.

## 6. Legacy Prompt Audit `[Claude docs]`

| Legacy Pattern | Action on Fable 5.2 |
| --- | --- |
| Standing delegate-instructions & prompt token budgets | Remove (cut cost with equivalent `high`/`xhigh` coding performance). |
| Opus 5.5 `"treat that answer as done"` chat lines | Remove (stops Fable 5.2 from self-correcting earlier mistakes). |
| `"Think less"` / hard style rules (`"<=20 words/sentence"`) | Remove (`"think less"` fails at `medium`+; word caps make prose choppy). |
| Accumulated absolute rules/notes | Rewrite with scope and reason; trim stuck memory. |

## 7. Final Reports & Safeguard Refusals `[Claude docs]`

- **Standalone reports:** Prompt for low-context readers (key points first, plain words, short sentences, prose for connected ideas, bullets for discrete items).
- **Refusals (`stop_reason: "refusal"`):** Never ask the model to write reasoning in response text (`reasoning_extraction`); read `display: "summarized"` thinking blocks instead. Model-specific `cyber`/`bio`/`frontier_llm`/`general_harms` refusals do not auto-fallback server-side.
