---
name: OpenAI GPT-6 core prompting reference
covers: Responses API developer-first caching (prompt_cache_key, prompt_cache_options), static prefix and ZDR reasoning replay, assistant phase, compaction, reasoning.effort, text.verbosity, strict structured outputs, tool calling & subsetting, brief-style prompting
---

# OpenAI GPT-6 Core (`Astra`, `Sol`, `Terra`, `Luna`)

## 1. Shared Context & Output Limits `[Vendor]`

- All GPT-6 tiers support a **`1,050,000`-token (`1.05M`) context window** (up to `~922,000` input tokens; some Codex/ChatGPT Work integrations default to `500,000`) and **`128,000` max output tokens**. `[Vendor]`

## 2. GPT-6.2 Responses API, Caching & Continuity `[Vendor]`

- **Prefix placement & cache controls:** On GPT-6.2, top-level `instructions` are appended *after* `input`. Place reusable rules in a leading `developer` item (`>=1,024`-token floor) to qualify for caching, reserving `instructions` for per-request guidance. Use `prompt_cache_key` (`<=64` chars) for tenant/cache isolation (never per-request random keys), `prompt_cache_options` (`mode: "implicit" | "explicit"`, `ttl: "30m" | "12h"`, `prewarm`, `comparison_response_id`; write-cost multipliers per tier `unverified`), and verify hits via `usage.input_tokens_details.cached_tokens`.
- **Reasoning persistence (stateful vs. ZDR) & `phase`:** Keep `previous_response_id` prefixes append-only (prefix edits drop downstream reasoning). For stateless/ZDR loops (`store: false`), pass `include: ["reasoning.encrypted_content"]` and replay `type: "reasoning"` items verbatim (`reasoning.summary`: `"auto"`, `"concise"`, `"detailed"`). On manual replay, preserve assistant `phase` (`"commentary"` vs `"final_answer"`) so preambles are not misread as final answers.
- **Overflow & Compaction:** `truncation` defaults to `"disabled"` (`400` on overflow; `"auto"` drops oldest items and breaks cache). For long agent loops, use `context_management: [{ type: "compaction", compact_threshold: <tokens> }]` or `POST /responses/compact` (`store=false` ZDR-safe), replaying the returned opaque `compaction` item (and any `configuration_update`) while dropping older pre-compaction turns.
- **Decouple thinking depth from output length:**
  - **`reasoning.effort`** (`low`, `medium`, `high`, `xhigh`, `max`; `none` on Terra/Luna): `low` (fast tool loops/extraction), `medium` (everyday coding/reviews), `high`/`xhigh` (complex debugging/refactors), `max` (intensive offline research/computer use).
  - **`text.verbosity`** (`low`, `medium` [default], `high`): Controls final prose length independently of `reasoning.effort`.
- **Sampling parameters:** `temperature`, `top_p`, and `top_k` are ignored, stripped, or rejected when reasoning is active (`reasoning.effort != "none"`).

## 3. Strict Structured Outputs & Tool Calling `[Vendor]`

- **`text.format` (`json_schema`, `strict: true`):** Every root and nested object requires `additionalProperties: false` and all properties listed in `required` (use `["<type>", "null"]` for optional fields). Root `anyOf` is forbidden, and `allOf`, `not`, `if`/`then`/`else`, `patternProperties`, and `unevaluatedProperties` are universally unsupported (`400 invalid_json_schema`); constraints like `minLength`, `maxLength`, `pattern`, `format`, `minimum`, `maximum`, `multipleOf`, `minItems`, `maxItems`, `uniqueItems`, `minProperties`, and `maxProperties` are supported on standard models (or note-only on some constraints) but rejected on fine-tuned models—enforce unsupported constraints in prompt rules and post-validation.
- **Static `tools` & subsetting:** Keep top-level `tools` static for prompt caching; restrict per-turn tools via `tool_choice: { type: "allowed_tools", mode: "auto" | "required", tools: [...] }` or use `defer_loading: true` (Tool Search) for large/MCP catalogs. Set `parallel_tool_calls: false` for 0–1 tool calls/turn (built-in tools cannot mix in parallel function batches); use `type: "custom"` with `grammar` (`syntax: "lark" | "regex"`) for unescaped freeform payloads (per-GPT-6 tier availability `unverified`).

## 4. Prompting Strategy & Starter Skeleton `[Vendor]` `[General]`

- **Concise & literal by default:** Write like a structured brief defining **Goals, Context, Constraints, Format, and Checks** with XML tags (`<context>`, `<constraints>`) or Markdown headers. Drop ceremonial persona fluff and manual `"think step by step"` nudges; start zero-shot and add few-shot examples only for rigid shapes.

```yaml
# GPT-6.2 Responses API prompt & settings skeleton [Vendor] [General]
model: gpt-6.2-astra
input:
  - role: developer   # first item in input for prompt caching
    content: "You are a precise software engineering assistant. Ask clarifying questions before editing if requirements are ambiguous; cite exact file paths and verify edge cases from context."
  - role: user
    content: "<context>\n{{code_or_docs}}\n</context>\n\n{{concrete_task}}"
reasoning: { effort: "high" }
text: { format: { type: "text" }, verbosity: "low" }
```
