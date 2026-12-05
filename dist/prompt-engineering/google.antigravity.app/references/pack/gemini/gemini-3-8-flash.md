---
name: Google Gemini 3.8 Flash prompting reference
covers: Gemini 3.8 Flash (gemini-3.8-flash), 1M input / 65K output limits, thinking_level (low/medium/high, minimal unsupported), temperature 1.0 default, thought_signature and previous_interaction_id, structured outputs, paired invariant framing, agentic prompting
---

# Google Gemini 3.8 Flash (`gemini-3.8-flash`)

## 1. Model Specs & `thinking_level` Controls `[Vendor]`

| Model ID | Context / Max Output | Supported `thinking_level` | Default | Unsupported / Error Triggers |
| :--- | :--- | :--- | :--- | :--- |
| **`gemini-3.8-flash`** | `1,048,576` input / `65,536` `max_output_tokens` | `low`, `medium`, `high` | **`medium`** | `thinking_level="minimal"` and legacy `thinking_budget` → validation error |

- **Combined output ceiling:** `max_output_tokens` caps `thoughtsTokenCount` + `candidatesTokenCount` combined. Tight budgets at `high` risk `MAX_TOKENS` truncation or empty text.
- **Level selection:** `low` (fast chat, routing, classification), `medium` (**default**, coding/agentic loops), `high` (complex math, logic, multi-file refactors).
- **Capabilities:** Accepts text, image, audio, video, PDF; supports `include_thoughts=True`, function calling, structured outputs, code execution, Search/Maps grounding, and Computer Use (preview).

## 2. Temperature, Sampling & Migration From `3.7 Flash` `[Vendor]`

- **Keep `temperature=1.0` (default):** Lowering `temperature` risks output degradation, loops, or unnatural formatting constraints.
- **Migration cleanup:** Update model string to `gemini-3.8-flash`, replace `thinking_budget` → `thinking_level` (`"minimal"` → `"low"`), drop deprecated `top_p`/`top_k`/`candidate_count` overrides, and replace prefilled model turns with standard history or `previous_interaction_id`.

## 3. Multi-Turn `thought_signature`, Caching, Tools & Structured Outputs `[Vendor]`

- **`thought_signature` continuity:** Rely on `google-genai` / `@google/genai` chat history objects or Interactions API `previous_interaction_id` / `store: true`; raw REST callers must echo `thoughtSignature` verbatim (`400` if omitted).
- **Context caching:** Supports automatic implicit caching (`>=4,096` tokens) and explicit `caches.create` (`>=4,096` min tokens, configurable `ttl` / `expire_time`; verify hits via `usage_metadata.cached_content_token_count`).
- **Structured outputs & function calling:** Pair `response_mime_type="application/json"` with `response_schema` / `response_json_schema` alongside function calling (`VALIDATED` mode applies when combining built-in tools + structured outputs) and `thinking_level` (leave `max_output_tokens` headroom above thinking tokens).

## 4. Prompting Patterns & Starter Skeleton `[Vendor]` `[General]`

- **Top-down anatomy & inverted-pyramid context:** Order rules → bulk context (`1M` max) → edge cases → direct task at the bottom (`"Using exclusively the documentation provided above..."`) → output/verification rules.
- **Paired invariant framing:** Pair positive mandates with explicit negative boundaries (`"Positive Mandate: Restrict all edits exclusively to existing paths. Negative Constraint: Absolute prohibition on instantiating new files on disk."`).
- **Agentic verification:** Instruct the model to plan, dry-run, check boundary conditions, and self-correct before finalizing; cap explanation verbosity if terse output is needed.

```yaml
# Gemini 3.8 Flash prompt & settings skeleton [Vendor] [General]
model: gemini-3.8-flash
system_instruction: "You are an autonomous engineering assistant. Positive Mandate: Restrict edits strictly to requested files. Negative Constraint: Avoid creating extra files or unrequested boilerplate."
contents:
  - "<context>\n{{codebase_or_documents}}\n</context>"
  - "<task>\nBased exclusively on the context above, {{concrete_task}}. Verify boundary conditions and edge cases before finalizing.\n</task>"
config:
  thinking_config: { thinking_level: "medium", include_thoughts: true }
  max_output_tokens: 16384
```
