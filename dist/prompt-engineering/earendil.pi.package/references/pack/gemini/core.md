---
name: Google Gemini 4 core prompting reference
covers: Unified 1M context and long decodes (32K sync / 64K stream / continuationToken), thinking_level, parallel/sequential thought_signature, Interactions API, ignored sampling params, implicit caching, media_resolution token budgets, functionCallingConfig modes, propertyOrdering & JSON limits, prompting strategy
---

# Google Gemini 4 Core (`Carbon`, `Neon`, `Hydrogen`, `Argon`)

## 1. Shared Context, Modalities & Output Limits `[Vendor]`

- **Context & decode limits:** All four Gemini 4 models share a **unified `1,048,576`-token (1M) context limit** (input + thinking + calls + output). Single foreground turns cap at **`32,768` (`32K`)** non-streaming or **`65,536` (`64K`)** streaming tokens before `finishReason: CONTINUATION`; resume up to 1M via `candidates[].continuationToken` (resend original payload + token without appending partial text; SDK `automatic_continuation` auto-loops) or `background=true`. `[Vendor]`
- **Modalities & tools:** Accepts text, image, audio, video, PDF, Microsoft Office (`.docx`, `.dotx`, `.doc`, `.pptx`, `.ppt`, `.xlsx`, `.xls`), and OpenDocument (`.odt`, `.odp`, `.ods`) files; supports Google Search grounding, code execution, function calling, and structured outputs. `[Vendor]`

## 2. Thinking Controls, Interactions & `thought_signature` `[Vendor]`

- **`thinking_level` validation:** Use `thinking_level` (`LOW`, `MEDIUM`, `HIGH`, `XHIGH` where supported) instead of legacy `thinking_budget`. Set `include_thoughts=True` to inspect thought summaries.
- **Interactions API (`store`, `background`, `system_input`):** `store=true` (default) retains 1 day (Free) / 55 days default (Paid, configurable 7/14/28/55) for `previous_interaction_id` chaining and `background=true` (>60s async tasks / paused tool calls); `store=false` disables both `previous_interaction_id` and `background=true`. Use `system_input` (`added_tools`/`removed_tools`) before `user_input` to inject mid-session rules or swap tools without flushing the prefix cache.
- **`thought_signature` continuity:** Use `google-genai` / `@google/genai` history objects or Interactions API (`store=true`). Raw REST callers must echo `thoughtSignature` verbatim (`400` if omitted): parallel `functionCall` batches carry `thoughtSignature` **only on the first call** (preserve exact part order + first signature), whereas sequential tool steps accumulate signatures per step (`inlineData` image-editing enforcement on Gemini 4 `unverified`).

## 3. Sampling, Caching, Media Budgets, Tools & Schemas `[Vendor]`

- **Sampling parameters ignored:** Custom `temperature`, `top_p`, and `top_k` are ignored (`thinking_level` governs generation dynamics); omit custom sampling overrides.
- **Context caching:** **Implicit caching only** across all Gemini 4 models (`>=4,096` tokens, up to 95% discount, best-effort in-memory TTL up to 24h); explicit `caches.create` / `cachedContents` is unsupported.
- **Per-item `media_resolution` & token math:** Set per content item (`unspecified`, `low`, `medium`, `high`, plus `ultra_high` per-item for computer use): Image (`280`/`560`/`1,120` for `low`/`medium`/`high` or `unspecified`), Video (`70` `low`/`medium`/`unspecified`, `280` `high` per frame; default `1` FPS unless `processing.fps` or agentic video understanding is used), Audio (`25` tokens/sec), PDF (`280`/`560`/`1,120` per page; native text free).
- **Function calling & structured outputs:** `functionCallingConfig.mode` supports `AUTO` (default), `VALIDATED` (**default** when combining built-in tools or structured outputs—enforces schema via constrained decoding while allowing text or calls), `ANY` (forces call), and `NONE`, with `allowedFunctionNames` whitelisting under `ANY`/`VALIDATED`. Pair `response_mime_type="application/json"` with `response_json_schema` and `propertyOrdering` (keys must match `properties` or `400`; place reasoning fields before answers); avoid huge `enum`s, deep `$ref` trees, optional/nullable branching, and complex `anyOf` unions (`400 INVALID_ARGUMENT` FSM explosion—mark fields `required`, flatten `anyOf`, move soft bounds to `description`).

## 4. Prompting Strategy & Starter Skeleton `[Vendor]` `[General]`

- **Consistent delimiters & positive framing:** Use XML tags **or** Markdown headings consistently—never mix both in one prompt. Align few-shot formatting (identical spacing/tags/newlines) and prefer positive directives over bare prohibitions. Put persistent persona, tone, temporal anchors, and formatting rules in `system_instruction`.
- **Context-first, query-last:** Place bulk context **first** and the concrete task at the **end** anchored with `"Based on the information above..."`.

```yaml
# Gemini 4 prompt & settings skeleton [Vendor] [General]
model: gemini-4-hydrogen
system_instruction: "You are a precise engineering assistant. Verify edge cases before answering and cite exact file paths."
contents:
  - "<context>\n{{large_docs_or_codebase}}\n</context>"
  - "<task>\nBased on the context above, {{concrete_task}}.\n</task>"
config:
  thinking_config: { thinking_level: "high" }
  # JSON: response_mime_type: "application/json", response_json_schema: <schema>
```
