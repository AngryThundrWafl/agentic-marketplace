---
name: Claude thinking and effort reference
covers: Adaptive vs manual thinking, budget_tokens deprecation/removal, output_config.effort levels & per-model defaults, thinking.display modes, raw-REST history preservation, prompt caching, CoT fallback, limits & sampling bans
---

# Claude Thinking & Effort

Scope note: Model-specific effort calibrations and thinking constraints override general defaults when both apply. `[Claude docs]`

## 1. Adaptive vs. Manual Thinking & Per-Model Matrix [Claude docs]

- **Adaptive thinking (`thinking: {"type": "adaptive"}`):** Claude evaluates each request's complexity and decides whether and how deeply to think. Reliably outperforms manual extended thinking on Anthropic evals and automatically enables interleaved thinking between tool calls.
- **Manual extended thinking (`thinking: {"type": "enabled", "budget_tokens": N}`):** Deprecated on Opus 4.6 and Sonnet 4.6; **returns `400`** on all 4.7, 4.8, 5, 5.1, 5.2, and 5.5 models (Mythos Preview still accepts it).
- **Turn-start rule:** Adaptive thinking does *not* guarantee a `thinking` block on every turn—select response blocks by `block.type`, never by index `0`.

| Model group | Omitting `thinking` | `"adaptive"` | `"enabled"` (`budget_tokens`) | `"between_tools"` | `"disabled"` |
| --- | --- | --- | --- | --- | --- |
| Fable 5–5.2, Mythos 5–5.2, Opus 5.5 | Adaptive (always on) | Adaptive | 400 error | 400 error | 400 error |
| Sonnet 5.5 | Adaptive (always on) | Adaptive | 400 error | OK at `effort` ≤ `high` (no up-front thinking; 400 at `xhigh`/`max`) | 400 error |
| Haiku 5.5, Opus 5 | Adaptive (on by default) | Adaptive | 400 error | 400 error | OK at `effort` ≤ `high` (400 at `xhigh`/`max`) |
| Sonnet 5 | Adaptive (on by default) | Adaptive | 400 error | 400 error | Thinking off |
| Opus 4.7, Opus 4.8 | Thinking off | Adaptive | 400 error | 400 error | Thinking off |
| Opus 4.6, Sonnet 4.6 | Thinking off | Adaptive | Extended (deprecated) | 400 error | Thinking off |
| Mythos Preview | Adaptive | Adaptive | Extended | 400 error | 400 error |
| Opus 4.5, Sonnet 4.5, Haiku 4.5 | Thinking off | 400 error | Extended | 400 error | Thinking off |

- **Managed Agents:** Thinking is always on; agent definitions have no `thinking` field (set `effort` on the model object/override instead).

## 2. Effort (`output_config.effort`) Levels & Model Calibration [Claude docs]

`output_config.effort` is behavioral soft guidance affecting **all** output tokens (thinking, response text, and tool call volume/verbosity—works with or without thinking). Do **not** pass `"adaptive"` as `effort`.

| Level | Thinking & tool-use behavior | Typical use |
| --- | --- | --- |
| `low` | Minimal thinking; skips simple queries; fewer/terser tool calls; acts directly without preamble | High-volume, speed-sensitive, chat, well-specified subagents |
| `medium` | Moderate thinking; skips simple queries. **Default on Opus 5.5 and Haiku 5.5** | Balanced speed/cost/quality; interactive coding, everyday agentic work |
| `high` | Deep reasoning on complex tasks. **Default on all other effort-capable models** | Complex reasoning, hard coding, research, agentic loops |
| `xhigh` | Deeper/more frequent reasoning than `high` | Long-horizon coding/agentic runs (>30 min, multi-million token budgets); recommended start for Opus 4.7/4.8 coding |
| `max` | Unconstrained token spending for deepest reasoning | Frontier math/science/open-ended ceiling runs (note: can overthink on simple/structured tasks) |

- **Model defaults & quirks:**
  - **Opus 5.5 & Haiku 5.5** default to `medium`; all other effort models default to `high`. Passing the model's default explicitly behaves identically to omitting `effort` (no cache break).
  - **Re-sweep on every model upgrade:** Same level names calibrate differently across versions (e.g., Fable 5.2 vs 5.1, Sonnet 5.5 vs 5, Opus 5.5 `medium` ≥ Opus 5 `high`).
  - **Opus 4.5:** Only extended-thinking-only model supporting `effort`—composes alongside `budget_tokens`.
  - **Output length:** On Opus 5 and Fable 5.2, `effort` barely alters visible reply length—prompt for conciseness/length separately.
  - **Availability caveat:** Not every model supporting `max` supports `xhigh` (for example, Opus 4.6 and Sonnet 4.6 support `low`, `medium`, `high`, and `max`, but omit `xhigh`).

## 3. Reading Thinking Output (`thinking.display`) [Claude docs]

- `"summarized"`: Readable summary of reasoning (never raw CoT). **Default on 4.6 and earlier.**
- `"omitted"`: Empty `thinking: ""` string + valid encrypted `signature` (identical `signature` to `"summarized"`). **Default on 4.7, 4.8, 5, 5.1, 5.2, 5.5, and Mythos Preview.** Cuts streaming TTFT; billing is unchanged.
- `"updates"` *(beta header `thinking-display-updates-2026-08-18`)*: Reasoning blocks have empty `thinking: ""`, while between-tool progress updates (`Fable 5–5.2`, `Mythos 5–5.2`, `Opus 5.5`, `Sonnet 5.5`) stream readable summary text. (On Sonnet 5.5, `type: "between_tools"` returns progress updates similarly without `display`.)
- **Never prompt for reasoning in visible response text** (e.g., `<thinking>` tags in output): newer models can refuse with `stop_reason: "refusal"` and `stop_details.category: "reasoning_extraction"`. Read `display: "summarized"` blocks instead.

## 4. Steering Thinking vs. Manual CoT [Claude docs]

Use controls in strict order: **(1) Set `effort` first → (2) Add prompt guidance only if needed.**
- **To reduce thinking:** Lower `effort` first. On **Fable 5.2** (at `medium`+), **Sonnet 5.5**, and **Haiku 5.5**, `"Answer directly without deliberating"` does *not* reliably suppress thinking—you must lower `effort`.
- **System prompt steering (other models):**
  - Reduce: `"Extended thinking adds latency and should only be used when it will meaningfully improve answer quality, typically for problems that require multistep reasoning. When in doubt, respond directly."`
  - Encourage: `"This task involves multistep reasoning. Think carefully before responding."`
- **Per-message steering (user turn):** Append `"Please think hard before responding."` or `"Answer directly without deliberating."` to steer a single turn without invalidating the prefix cache.
- **General vs. prescriptive prompting:** Prefer `"think thoroughly"` and worked 3–5 multishot examples over rigid step-by-step plans. After tools: `"After receiving tool results, carefully reflect on their quality and determine optimal next steps before proceeding."`
- **Manual CoT fallback:** Only when thinking is genuinely off (`disabled` on older/supported models): ask Claude to reason step by step and wrap the final answer in `<answer>` tags (avoid asking models subject to `reasoning_extraction` refusals to emit raw reasoning).
  - **Opus 4.5 quirk (thinking off):** Sensitive to the word `"think"`—use `"consider"`, `"evaluate"`, or `"reason through"`.
- **Self-checking:** `"Before you finish, verify your answer against [test criteria]"` improves math/coding accuracy, **except on Opus 5**, where extra verification lines cause over-verification (remove them on Opus 5).

## 5. Raw-REST Multi-Turn Thinking Caveats [Claude docs]

- **Append-only history & block pass-back (raw API only; harness-handled in SDKs/agents):** Pass `thinking` and `redacted_thinking` blocks back unchanged in tool loops without toggling `thinking` mid-turn. On preserved-thinking models (`Fable 5.1/5.2`, `Mythos 5.1/5.2`, `Opus 5.5`, `Sonnet 5.5`, `Haiku 5.5`), editing `system`, `tools`, or earlier messages invalidates later thinking blocks (`400` prefix check)—use mid-conversation `system` messages or server compaction (`clear_thinking_20251015`) instead.

## 6. Cost, Caching, Limits & API Compatibility [Claude docs]

- **`max_tokens` & streaming:** `max_tokens` is a **hard per-request cap** covering thinking + visible text combined (up to **128K** on `4.6`–`5.5` models; **64K** on `4.5`; **300K** on Batches beta `output-300k-2026-03-24`). Leave headroom; SDK requires streaming when `max_tokens > 21,333` (and Batches if thinking > ~32K tokens).
- **Prompt caching:** Changing `thinking` mode, `budget_tokens`, or top-level `output_config.effort` invalidates cache breakpoints. Vary effort mid-session without breaking cache via **per-message effort** (beta `mid-conversation-output-config-2026-07-01` via `role: "system"`; invalid with `disabled` or `between_tools`).
- **Sampling params & forced tools (`400` errors):**
  - Non-default `temperature`/`top_p`/`top_k` (or sending both `temperature` and `top_p`) returns **400** on `4.7`/`4.8`/`5`/`5.1`/`5.2`/`5.5`/`Mythos Preview`; under API `2026-10-21`, sending *any* `temperature`/`top_p`/`top_k` returns **400** on every model.
  - Forced `tool_choice` (`"any"` or `"tool"`) fails with manual extended thinking, and returns **400** on every request for `Fable 5.1/5.2`, `Mythos 5.1/5.2`, `Opus 5.5`, and `Sonnet 5.5`—use `tool_choice: {"type": "auto"}` + `strict: true` / `output_config.format`.

## 7. Gaps / `unverified`

- Exact internal token multipliers per `effort` level (`low`–`max`) are `unverified`—measure via evals.
