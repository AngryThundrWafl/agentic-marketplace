---
name: Claude Sonnet 5.5 prompting reference
covers: Claude Sonnet 5.5 (effort calibration, initiative/scope, between_tools thinking, JSON reasoning, progress updates, tool use, Advisor tool, mid-turn messages, coding verification, visual tools, refusals)
---

# Claude Sonnet 5.5

## 1. Calibrate Effort `[Claude docs]`

Effort levels are **recalibrated** vs. Sonnet 5; run a fresh sweep:

| Effort | Workload | Constraints |
| --- | --- | --- |
| `low` / `medium` | Chat, latency-sensitive work, well-specified agentic coding (`medium`) | May pause early unless scoped (§2) |
| `high` *(API default)* | General starting point | `between_tools` valid `<=high` |
| `xhigh` / `max` | Measured eval gains only | `between_tools` returns **400**; spawns extra reviewer subagents (§2) |

- Set `max_tokens: 128000` with streaming for agentic coding. Lower `effort` to reduce thinking (`system` instructions don't reliably shrink it). Use beta per-message effort to vary effort without breaking cache (**400** if `between_tools` is active).

## 2. Steer Initiative and Scope `[Claude docs]`

- **Early check-ins (`low` / `medium`) & unrequested additions:** Raise effort first, or add **verbatim** (add only paragraph 2 at `xhigh`/`max` to keep edits minimal):

```text
Keep working until everything the user asked for is done, and only stop to ask when you can't go on without the user or before a risky step.

When the work the user asked for is done and checked, stop and report. Don't add features, tests, files, docs, or refactors that weren't asked for. If you think one would help, mention it at the end instead of doing it.
```

- **Extra review rounds (`xhigh` / `max`):** Cuts `max`-effort coding cost `~1/3` by preventing unrequested reviewer subagents (**verbatim**):

```text
When the work the user asked for is done and its checks pass, stop and report. Don't start extra rounds of review or hardening on your own, and don't launch reviewer subagents unless the user asked for a review. If you think a deeper review is worth doing, say so at the end.
```

- **Open-ended prompts (**verbatim**):**

```text
When the user asks for ideas, options, or a plan, give them that and stop. Don't start building or changing anything until they say to go ahead.
```

## 3. `between_tools` & JSON Reasoning `[Claude docs]`

- **`thinking: {"type": "between_tools"}`:** Valid only at `effort <= high` (`xhigh`/`max`, per-message `effort`, `display`, `budget_tokens`, or `block_binding` → **400**). Remove `"do not think"` rules. Tool-free requests skip thinking; use adaptive for multi-step reasoning.
- **JSON reasoning (`output_config.format`):** Sonnet 5.5 often skips thinking at `low`/`medium`—append to `system` (**verbatim**): `Think the problem through before you answer.` (or use `xhigh` adaptive; `between_tools` ignores the nudge).
- **Guard `stop_reason`:** Treat `stop_reason: "max_tokens"` as failed even if partial text parses as JSON, and retry.

## 4. Progress Updates, Tools, Mid-Turn Text & Verification `[Claude docs]`

- **Progress updates:** Set `thinking.display: "updates"` (beta `thinking-display-updates-2026-08-18`) or `between_tools`; strip `"hold all findings for the final response"`.
- **Tool use in chat/knowledge work:** Strip `"only use tools when strictly necessary"` / `"minimize tool calls"`. Add **verbatim**:

```text
Use the search tool to check specifics that may have changed since your training, such as what is allowed, required, or charged, even when you feel confident. For researched work such as a report or a comparison, gather current sources rather than writing from your training knowledge.
```

- **Mid-turn user messages:** Append mid-turn user text as a `text` block *after* the last `tool_result` in the same `user` message (never inside `tool_result`, which risks indirect-injection false positives).
- **Coding verification (`low` effort, **verbatim**):**

```text
When you change code that can be run, built, or type-checked, run a real check that exercises the change before reporting it done: the project's tests, type-checker, or build, or the changed command itself. A syntax-only check, or a check command that failed to start, does not count; if all that is missing is the project's declared dependencies, install them with its own package manager and lockfile (for example, npm install or pip install -r requirements.txt), never through sudo or the system package manager, unless told not to. Only if no real check can run here, say which one you did not run and why instead of reporting the change as done.
```

- **Visual inputs:** Supply a crop/zoom/image-code tool (`multimodal-crop-tool` cookbook) for charts (`high` + tools beats `max` without tools) and dense technical drawings (`high`+).
- **Advisor Tool (`advisor-tool-2026-03-01`):** Declare `type: "advisor_20260301"`, `name: "advisor"` paired with a higher-tier `Opus`/`Fable`/`Mythos` advisor (lower-tier → `400`; set `max_uses` and optional `caching: {"type": "ephemeral", "ttl": "5m"|"1h"}`; exact `5.5`/`5.2` allowlist `unverified`). State explicit escalation triggers (architectural forks, recurring error loops, final validation); `advisor()` takes zero arguments (server forwards full history), and raw API callers must echo `server_tool_use` + `advisor_tool_result` (`advisor_redacted_result`) verbatim.

## 5. Safeguard Refusals `[Claude docs]`

- Declines return `stop_reason: "refusal"` (`cyber`, `bio`, `frontier_llm`, `reasoning_extraction`, `general_harms`). Beta server-side fallback retries `cyber`/`frontier_llm` on Sonnet 5 (not `bio`/`reasoning_extraction`/`general_harms`). Never ask for reasoning in response text; read `display: "summarized"` thinking blocks instead.
