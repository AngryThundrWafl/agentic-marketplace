---
name: Google Gemini 4 core prompting reference
covers: Unified 1M context and long decodes, thinking_level, thought_signature, Interactions API, ignored sampling params, implicit caching, media_resolution, expanded file inputs, prompting strategy, starter skeleton
---

# Google Gemini 4 Core (`Carbon`, `Neon`, `Hydrogen`, `Argon`)

## 1. Shared Context, Modalities & Output Limits `[Vendor]`

- **Context & decode limits:** All four Gemini 4 models share a **unified `1,048,576`-token (1M) context limit** (input + thinking + calls + output). Standard foreground streams decode up to `65,536` (`64K`) output tokens; long decodes extend up to 1M via SDK segmentation, `background=true`, or `continuation_token` (`v1beta1`). `[Vendor]`
- **Modalities & tools:** Accepts text, image, audio, video, PDF, Microsoft Office (`.docx`, `.dotx`, `.doc`, `.pptx`, `.ppt`, `.xlsx`, `.xls`), and OpenDocument (`.odt`, `.odp`, `.ods`) files; supports Google Search grounding, code execution, function calling, and structured outputs. `[Vendor]`

## 2. Thinking Controls & `thought_signature` `[Vendor]`

- **`thinking_level` validation:** Use `thinking_level` (`LOW`, `MEDIUM`, `HIGH`, `XHIGH` where supported) instead of legacy `thinking_budget`. Set `include_thoughts=True` to inspect thought summaries.
- **`thought_signature` continuity:** Use `google-genai` / `@google/genai` chat history objects or Interactions API (`store: true`) so `thought_signature` passes automatically; raw REST callers must echo `thoughtSignature` verbatim (`400` if omitted).

## 3. Sampling, Context Caching & Per-Item Media Resolution `[Vendor]`

- **Sampling parameters ignored:** Custom `temperature`, `top_p`, and `top_k` are ignored (`thinking_level` governs generation dynamics); omit custom sampling overrides.
- **Context caching:** Implicit caching is automatic on shared prefixes `>=4,096` tokens (durable by default). Explicit context caching is unsupported on `gemini-4-hydrogen` (`unverified` on `carbon`, `neon`, `argon`).
- **Per-item `media_resolution`:** Set multimodal token allocation per content item (`unspecified`, `low`, `medium`, `high`), e.g., `"high"` for dense diagrams and `"low"` for supporting screenshots.

## 4. Prompting Strategy & Starter Skeleton `[Vendor]` `[General]`

- **Direct & concise by default:** Request thorough/explanatory style explicitly if needed. Put persistent persona, tone, temporal anchors, and formatting rules in `system_instruction`.
- **Context-first, query-last:** Wrap sections in XML tags or Markdown headers; place bulk context **first** and the concrete task at the **end** anchored with `"Based on the information above..."`.
- **Structured outputs:** Pair `response_mime_type="application/json"` with `response_json_schema` (JSON Schema / Pydantic / Zod).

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
