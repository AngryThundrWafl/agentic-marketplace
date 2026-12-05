---
name: Claude core prompting principles
covers: Prerequisite eval workflow, clarity and directness, examples, XML tags, system role, prompt caching, vision/PDFs/Citations, tool definitions & disable_parallel_tool_use, migration defaults
---

# Claude Core Prompting Principles

Scope note: Covers current Claude models (Fable 5.2, Mythos 5.2, Fable 5.1, Mythos 5.1, Fable 5, Mythos 5, Opus 5.5, Opus 5, Opus 4.8, Opus 4.7, Opus 4.6, Sonnet 5.5, Sonnet 5, Sonnet 4.6, Haiku 5.5, Haiku 4.5). Model-specific behavior overrides general defaults when both apply. `[Claude docs]`

## 1. Prerequisites & Core Clarity Rules `[Claude docs]`

Before tuning prompts, lock down success criteria, evals, and a baseline draft (latency/cost targets are often solved faster by switching models than by prompt tuning).

| Principle | Rule | Concrete Example / Exception |
| --- | --- | --- |
| **Clear & direct** | Pass the colleague test; ask explicitly for direct action or thoroughness (models follow instructions literally). | Replace `"Create an analytics dashboard"` with `"Include as many relevant features and interactions as possible. Go beyond the basics..."` |
| **Sequential steps** | Use numbered lists or bullets when step order or completeness matters. | `1. Extract quotes → 2. Analyze → 3. Format output` |
| **Motivation ("Why")** | Explain *why* a constraint matters so Claude generalizes to edge cases. | Instead of `NEVER use ellipses`, write: `"Your response will be read aloud by a text-to-speech engine, so never use ellipses since it cannot pronounce them."` |
| **Positive framing** | State what *to* do and align prompt formatting to desired output formatting (less markdown in prompt → less in output). | `"Your response should be composed of smoothly flowing prose paragraphs"` instead of `"Do not use markdown"`. |
| **Negative-rule exception** `[General]` | Reserve hard negative rules for specific failure modes observed in evals. | Banning specific frontend anti-patterns or TTS hazards with an explicit reason. |

## 2. Examples (Few-Shot / Multishot Prompting) [Claude docs]

Examples are one of the most reliable ways to steer output format, tone, structure, and reasoning style:
- **Count:** Include **3–5 examples** for best results.
- **Relevant:** Mirror your real task inputs and outputs closely.
- **Diverse:** Cover edge cases and vary phrasing/structure so Claude does not latch onto accidental patterns.
- **Structured:** Wrap each in `<example>` tags (and a set in `<examples>`) so Claude separates examples from instructions.
- Worked examples (problem → method → expected answer) also shape how Claude reasons inside its thinking blocks.
- You can ask Claude to evaluate your examples for diversity/relevance or generate additional edge-case examples.

## 3. Structure Prompts with XML Tags [Claude docs]

- Use XML tags (`<instructions>`, `<context>`, `<input>`, `<examples>`, `<documents>`) to separate instructions, reference material, examples, and variable user input unambiguously.
- Use consistent, descriptive tag names across the prompt.
- Nest tags for hierarchical data (`<documents>` containing `<document index="n">`).
- Note: For untrusted user-pasted blocks on newer models (such as Opus 5.5), wrap pasted text in random-ID `<pasted_content id="...">` tags per model-specific guidance. `[General]`

## 4. Give Claude a Role (`system` Prompt) [Claude docs]

- Set a focused role in the API `system` parameter to anchor domain expertise, behavior, and tone (even a single sentence helps, e.g., `"You are a helpful coding assistant specializing in Python."`).
- If Claude must identify itself or choose an LLM inside an app, state identity and exact model string explicitly (e.g., `"The assistant is Claude, created by Anthropic. The current model is Claude Opus 5.5."` and exact string `claude-opus-5-5`). [Claude docs]

## 5. Long Context Prompting (20k+ Tokens) [Claude docs]

- **Data at the top, query at the bottom:** Place long documents and large data inputs near the top of the prompt, *above* your query, instructions, and examples. Putting queries at the end improved response quality by up to **30%** in tests, especially with complex multidocument inputs.
- **Structured document metadata:** Wrap each source in `<document index="n">` with `<source>` and `<document_content>` subtags inside `<documents>`.
- **Quote-grounding before answering:** For large-document analysis/diagnosis, instruct Claude to extract verbatim relevant quotes into `<quotes>` tags first, then produce its analysis (e.g., in `<info>`) based on those quotes. This anchors attention on relevant passages and filters noise.

## 6. Prompt Caching, Multimodal & Citations `[Claude docs]`

- **Prompt caching order & breakpoints:** Keep strict prefix order `tools` → `system` → `messages`, placing static instructions/documents first and dynamic timestamps/state last. Use `<=4` `cache_control: {"type": "ephemeral"}` breakpoints (automatic top-level caching consumes 1 slot). Minimum cacheable prefix is `512` tokens on `5.5`/`Fable 5.2`/`Mythos 5.2`/`Opus 5` (`1,024`–`4,096` on older models); TTL is `5m` (1.25× write, refreshed on hit) or `1h` (2× write)—mixing incompatible TTLs across blocks returns `400`.
- **Vision, PDFs & Files API:** Place images and PDFs *before* queries. Send upright, unencrypted PDFs (`<=100` pages `<1M` ctx / `<=600` pages `1M` ctx, `<=128 MB`) using logical page numbers and Files API `file_id` for reuse. Images auto-scale to `1,568 px` (`~1.15 MP`) or `2,576 px` (`~3.75 MP`) on `4.7+` models (avoid `<200 px`); give dense charts/UI a crop/zoom tool (`multimodal-crop-tool` cookbook).
- **Native Citations (`citations: {"enabled": true}`):** Prefer over prompt-based quoting on text/PDFs (`cited_text` does not count toward `max_tokens`); cannot cite raw images, mix cited and uncited documents, or combine with `output_config.format` (`400`; `citations` + `thinking` token accounting `unverified`).

## 7. Tool Authoring & Parallelism Controls `[Claude docs]`

- **Tool schemas & examples:** Write 3–4+ sentence `description`s covering purpose, when *and when not* to call, parameter semantics, and limits; namespace tools by service and consolidate related actions. Add `input_examples` on complex/nested user-defined tools (must validate against `input_schema`; unsupported on server/computer-use tools).
- **Force sequential calls:** Set `tool_choice: {"type": "auto", "disable_parallel_tool_use": true}` inside `tool_choice` (never top-level) on the generating turn (incompatible with Programmatic Tool Calling).

## 8. Migration Defaults for Modern Claude Models `[Claude docs]`

When updating prompts built for earlier Claude generations, specify exact desired behavior and soften aggressive anti-laziness wording (`"CRITICAL: You MUST..."` → neutral `"Use [tool] when..."`). Load `shared/output-and-formatting.md` and `shared/thinking-and-effort.md` directly from `SKILL.md` for prefill removal and adaptive-thinking migration.
