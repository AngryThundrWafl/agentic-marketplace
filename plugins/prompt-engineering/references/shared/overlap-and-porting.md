---
name: Cross-family overlap and porting guide
covers: What transfers cleanly vs. what breaks when porting prompts across Claude 4.8–5.5/Fable, OpenAI GPT-6, Google Gemini (Gemini 4 and 3.8 Flash), and open-weight families (DeepSeek-R1/0528, Qwen3, gpt-oss, Llama 3.3/4, Inkling 2 Mini)
---

# Cross-Family Overlap & Porting Guide

## 1. What Transfers Cleanly Across Families `[General]`

- **Explicit task criteria & step ordering:** Clear scope, numbered steps, explicit stop/uncertainty conditions, and empirical evals before tuning transfer across Claude, Gemini, and open-weight models. `[Claude docs]` `[Vendor]` `[General]`
- **Context-first / query-last grounding:** Placing large reference inputs above instructions/queries and requiring inline or quote-first attribution works across Claude (`<documents>` + `<quotes>`), Google Gemini (bulk context first, concrete query at bottom), and DeepSeek-R1-0528 (`[file content begin]` / `[webpage X begin]` + `[citation:X]`). `[Claude docs]` `[Vendor]` `[General]`
- **Untrusted-input isolation:** Separating developer instructions from retrieved/user-pasted content transfers conceptually, though the wire container differs (`tool_result` JSON + random-ID `<pasted_content>` tags on Claude vs. Gemini `system_instruction` separation vs. Harmony roles vs. Llama `system` separation). `[Claude docs]` `[Vendor]` `[General]`
- **Model-level vs. prompt-level responsibility:** Irreversible/payment gates, hard timeouts, and completion loops belong in harness/tool code rather than prompt prose alone across all models. `[Claude docs]` `[General]`

## 2. Cross-Family Translation Map (`[Claude docs]` vs. `[Vendor]`)

| Dimension | Claude (`4.8`–`5.5`, `Fable`) | OpenAI (`GPT-6`) | Gemini (`4`, `3.8 Flash`) | Open-Weight (`R1`, `Qwen3`, `gpt-oss`, `Llama`, `Inkling`) |
| --- | --- | --- | --- | --- |
| **Instruction role** | `system` (immutable on `5.1+`/`5.5`) | `developer` (static prefix first) | `system_instruction` | `R1` orig: `user` only; `R1-0528`/`Qwen3`/`Llama`/`Inkling`: `system`; `gpt-oss`: `developer` (`system` = identity/date/`Reasoning:`) |
| **Delimiters** | XML tags + `tool_result` JSON | Markdown / XML | XML tags **or** Markdown (never mix) | `R1-0528`: `[file content begin]`/`[citation:X]`; `gpt-oss`: Harmony channels; `Llama`: `<\|eot_id\|>` (`3.3`) / `<\|eot\|>` (`4`) |
| **Thinking control** | `thinking: {"type": "adaptive"}` + `output_config.effort` | `reasoning.effort` (`low`–`max`; `none` on Terra/Luna) | `thinking_level` (`4` Neon/H2: `low`–`xhigh`; Carbon/Argon/`3.8`: `low`–`high`) | `R1`: `<think>\n` prefill (`0528` auto); `Qwen3`: `enable_thinking` + `/think` \| `/no_think`; `Qwen3.5`: `chat_template_kwargs.enable_thinking` (no `/think` \| `/no_think` soft switches); `gpt-oss`: `Reasoning:`; `Inkling`: `reasoning_effort` (`0.0`–`0.99`) |
| **Sampling** | Omit (`400` on `4.7+` / `2026-10-21`) | Omit with reasoning (`none` allows `temp`/`top_p`) | `4`: ignored; `3.8`: keep `1.0` | `R1`/`Qwen3` thinking: `0.6`/`0.95` (never `0`); `Qwen3.5` coding: `0.6`, `presence_penalty=0.0`; `gpt-oss`: `1.0`/`1.0`; `Llama 3.3`/`4-Scout`: `0.6`/`0.9`; `Inkling`: `1.0` |
| **Structured JSON** | `output_config.format` + `strict: true` tools | `text.format` `json_schema` (`strict: true`) | `response_mime_type` + `response_json_schema` + `propertyOrdering` | `gpt-oss` `# Response Formats` is **advisory** (pair grammar sampling); `R1-0528` native JSON; others `unverified` |
| **Prefill / CoT ask** | Last-turn prefill `400`; visible CoT → `reasoning_extraction` refusal | Use `developer` / `text.format` (no prefill) | Multi-turn history / schema (no prefill) | `R1` orig **requires** `<think>\n` prefill; `gpt-oss` drops `analysis` after `final` |

## 3. Concise Porting Checklist `[General]`

1. **Swap wire format first:** Match `system`/`system_instruction`/`developer`/`user` roles, chat template tokens, and Harmony/XML/bracket delimiters to the target model. `[General]`
2. **Reset inference controls:** Remove `temperature`/`top_p` for Claude (`4.7+`) and Gemini 4 (keep `temperature=1.0` on Gemini 3.8 Flash); enforce non-greedy `0.6`/`0.95` for Qwen3/DeepSeek-R1 thinking; map `budget_tokens` / `thinking_budget` → `output_config.effort`, `thinking_level`, or `Reasoning:`. `[Claude docs]` `[Vendor]`
3. **Update history & parser logic (raw API):** Keep Claude `thinking`/`redacted_thinking` append-only; preserve Gemini `thought_signature` verbatim; strip Qwen3 `<think>`; keep `gpt-oss` `analysis` only across tool turns; read Claude blocks by `block.type` (not index `0`). `[Claude docs]` `[Vendor]`
4. **Strip legacy anti-patterns:** Delete prefill hacks, `"do not think"` lines on adaptive-only Claude models, visible-CoT tags (`reasoning_extraction`), and `"be conservative"` review bars. `[Claude docs]`
5. **Re-run evals & sweep effort/temperature:** Validate tool-call reliability, schema adherence, refusal rates, and `max_tokens` headroom on the target model before shipping. `[Claude docs]` `[General]`
