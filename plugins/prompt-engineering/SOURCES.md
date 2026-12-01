# Reference Pack Source Provenance

Tags: `[Claude docs]` = Anthropic Platform documentation. `[Vendor]` = Google Gemini, DeepSeek, Qwen, OpenAI, Thinking Machines, and Meta documentation/model cards. `[General]` = pack provenance/maintenance rules. `unverified` = absent from fetched sources.
Sources below were fetched between **`2026-11-24`** and **`2026-11-30`** (see per-row `Fetched` column). The distilled files under `references/` (materialized into `skills/*/references/pack/` at build time) are the committed runtime reference. `[General]`

Contents: 1 Claude core · 2 Claude model-specific · 3 Open-weight cards · 4 Google Gemini docs & cards · 5 OpenAI API docs · 6 Agent Plugins & Skills specs

## 1. Claude Platform Core, Formatting, Thinking, Guardrails & Evals (`[Claude docs]`)

| Reference File(s) | Exact Source URL | Fetched | Notes / Redirects |
| --- | --- | --- | --- |
| `claude/core.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/overview` | `2026-11-24` | Canonical overview page. |
| `claude/core.md`, `shared/output-and-formatting.md`, `shared/thinking-and-effort.md`, `shared/tools-and-agents.md`, `claude/fable-5-2.md`, `claude/opus-5-5.md`, `claude/sonnet-5-5.md`, `claude/haiku-5-5.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices` | `2026-11-24` | Canonical target for all 5 redirected core pages below. |
| `claude/core.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/be-clear-and-direct` | `2026-11-24` | **Redirects** to `claude-prompting-best-practices`. |
| `claude/core.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/use-xml-tags` | `2026-11-24` | **Redirects** to `claude-prompting-best-practices`. |
| `claude/core.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/long-context-tips` | `2026-11-24` | **Redirects** to `claude-prompting-best-practices`. |
| `shared/thinking-and-effort.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/chain-of-thought` | `2026-11-24` | **Redirects** to `claude-prompting-best-practices`. |
| `shared/thinking-and-effort.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/extended-thinking-tips` | `2026-11-24` | **Redirects** to `claude-prompting-best-practices`. |
| `shared/output-and-formatting.md` | `https://platform.claude.com/docs/en/build-with-claude/structured-outputs` | `2026-11-24` | JSON schemas, `strict: true`, SDK helpers, limits. |
| `shared/thinking-and-effort.md` | `https://platform.claude.com/docs/en/build-with-claude/thinking` | `2026-11-24` | Adaptive/manual thinking, `display`, prefix checks. |
| `shared/thinking-and-effort.md` | `https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost` | `2026-11-24` | Steering order, cost & caching interactions. |
| `shared/thinking-and-effort.md` | `https://platform.claude.com/docs/en/build-with-claude/effort` | `2026-11-24` | `output_config.effort` levels and per-model matrix. |
| `shared/guardrails.md` | `https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations` | `2026-11-24` | Grounding, quotes, uncertainty, best-of-N. |
| `shared/guardrails.md` | `https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/increase-consistency` | `2026-11-24` | Structured outputs, examples, KB retrieval, character. |
| `shared/guardrails.md` | `https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks` | `2026-11-24` | Direct/indirect injection, `tool_result`, Haiku screen. |
| `shared/guardrails.md` | `https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-prompt-leak` | `2026-11-24` | Post-processing, secret omission, conditional use. |
| `shared/evals-and-latency.md` | `https://platform.claude.com/docs/en/test-and-evaluate/develop-tests` | `2026-11-24` | Criteria, eval design, metric pairings, graders. |
| `shared/evals-and-latency.md` | `https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-latency` | `2026-11-24` | TTFT vs. baseline latency, `haiku-5-5`, streaming. |

## 2. Claude Model-Specific Prompting Pages (`[Claude docs]`)

| Reference File | Exact Source URL | Fetched | Model(s) Covered |
| --- | --- | --- | --- |
| `claude/fable-5-2.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2` | `2026-11-24` | Claude Fable 5.2 & Mythos 5.2 |
| `claude/opus-5-5.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5` | `2026-11-24` | Claude Opus 5.5 |
| `claude/sonnet-5-5.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-sonnet-5-5` | `2026-11-24` | Claude Sonnet 5.5 |
| `claude/haiku-5-5.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-haiku-5-5` | `2026-11-24` | Claude Haiku 5.5 |
| `claude/legacy.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-1` | `2026-11-24` | Claude Fable 5.1 & Mythos 5.1 |
| `claude/legacy.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5` | `2026-11-24` | Claude Fable 5 & Mythos 5 |
| `claude/legacy.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5` | `2026-11-24` | Claude Opus 5 |
| `claude/legacy.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-4-8` | `2026-11-24` | Claude Opus 4.8 |
| `claude/legacy.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-sonnet-5` | `2026-11-24` | Claude Sonnet 5 |

*(Cross-referenced cookbook URL cited in source docs: `https://platform.claude.com/cookbook/multimodal-crop-tool` — not separately fetched.)* `[Claude docs]`

## 3. Open-Weight Model Cards & Format Docs (`open-weight/*`, `[Vendor]`)

| Reference File | Model / Spec | Exact URL | URL Provenance (`embedded` vs. `derived`) | Fetched |
| --- | --- | --- | --- | --- |
| `open-weight/deepseek-r1.md` | **DeepSeek-R1** | `https://huggingface.co/deepseek-ai/DeepSeek-R1` | **Embedded** directly in model card. | `2026-11-24` |
| `open-weight/deepseek-r1.md` | **DeepSeek-R1-0528** | `https://huggingface.co/deepseek-ai/DeepSeek-R1-0528` | **Derived** from card; embeds `https://github.com/deepseek-ai/DeepSeek-R1`. | `2026-11-24` |
| `open-weight/qwen3.md` | **Qwen3-235B-A22B** | `https://huggingface.co/Qwen/Qwen3-235B-A22B` | **Embedded** via `LICENSE` link in model card. | `2026-11-24` |
| `open-weight/qwen3.md` | **Qwen3-32B** | `https://huggingface.co/Qwen/Qwen3-32B` | **Embedded** via `LICENSE` link in model card. | `2026-11-24` |
| `open-weight/qwen3.md` | **Qwen3-235B-A22B-Instruct-2507** | `https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507` | **Embedded** via `LICENSE` link in model card. | `2026-11-24` |
| `open-weight/qwen3.md` | **Qwen3-235B-A22B-Thinking-2507** | `https://huggingface.co/Qwen/Qwen3-235B-A22B-Thinking-2507` | **Embedded** via `LICENSE` link in model card. | `2026-11-24` |
| `open-weight/gpt-oss.md` | **OpenAI `gpt-oss-120b`** | `https://huggingface.co/openai/gpt-oss-120b` | **Derived** from `model_id = "openai/gpt-oss-120b"` in model card. | `2026-11-24` |
| `open-weight/gpt-oss.md` | **OpenAI `gpt-oss-20b`** | `https://huggingface.co/openai/gpt-oss-20b` | **Embedded** directly in model card. | `2026-11-24` |
| `open-weight/gpt-oss.md` | **Harmony Repo** | `https://github.com/openai/harmony` | **Embedded** directly in Harmony README. | `2026-11-24` |
| `open-weight/gpt-oss.md` | **Harmony Cookbook Guide** | `https://cookbook.openai.com/articles/openai-harmony` | **Embedded** in Harmony README. | `2026-11-24` |
| `open-weight/llama.md` | **Meta Llama 3.3 70B Instruct** | `https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct` | **Derived** from card; embeds `https://github.com/meta-llama/llama-models/blob/main/models/llama3_3/LICENSE`. | `2026-11-24` |
| `open-weight/llama.md` | **Llama 3.3 & 4 Prompt Format Docs** | `https://github.com/meta-llama/llama-models` | **Derived** from model-card repo links. | `2026-11-24` |
| `open-weight/llama.md` | **Meta Llama 4 (`Scout` / `Maverick`)** | `https://huggingface.co/meta-llama` | **Derived** (exact HF repo slug not embedded); card embeds `https://github.com/meta-llama/llama-models/blob/main/models/llama4/LICENSE`. | `2026-11-24` |
| `open-weight/inkling.md` | **Thinking Machines `Inkling-2-Mini`** | `https://huggingface.co/thinkingmachines/Inkling-2-Mini` | **Embedded** directly in model card (`README.md`, `generation_config.json`, `chat_template.jinja`). | `2026-11-26` |
| `open-weight/inkling.md` | **Inkling 2 Mini Announcement** | `https://thinkingmachines.ai/news/inkling-2-mini/` | **Embedded** in model card §6 and vLLM recipe. | `2026-11-26` |
| `open-weight/inkling.md` | **vLLM Inkling 2 Mini Recipe** | `https://recipes.vllm.ai/thinkingmachines/Inkling-2-Mini` | **Embedded** in model card §2 (vLLM link). | `2026-11-26` |
| `open-weight/inkling.md` | **oMLX `Inkling-2-Mini-oQ4e-mtp`** | `https://huggingface.co/mlx-community/Inkling-2-Mini-oQ4e-mtp` | **Embedded** directly in MLX quantized model card (`base_model: thinkingmachines/Inkling-2-Mini`). | `2026-11-26` |

## 4. Google Gemini API Docs & DeepMind Model Cards (`gemini/*`, `[Vendor]`)

| Reference File(s) | Model / Topic | Exact URL | Fetched | Notes |
| --- | --- | --- | --- | --- |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md`, `shared/overlap-and-porting.md`, `shared/model-delta-matrix.md` | **Gemini API Models** | `https://ai.google.dev/gemini-api/docs/models` | `2026-11-24` | Model IDs, limits, modalities, capabilities. |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md`, `shared/overlap-and-porting.md` | **Prompting Strategies** | `https://ai.google.dev/gemini-api/docs/prompting-strategies` | `2026-11-24` | Structure, system instructions, long context. |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md`, `shared/overlap-and-porting.md`, `shared/model-delta-matrix.md` | **Gemini Thinking** | `https://ai.google.dev/gemini-api/docs/thinking` | `2026-11-24` | `thinking_level`, `include_thoughts`, `max_output_tokens`. |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md`, `shared/overlap-and-porting.md`, `shared/model-delta-matrix.md` | **Thought Signatures** | `https://ai.google.dev/gemini-api/docs/thought-signatures` | `2026-11-24` | Encrypted reasoning state & `400` enforcement. |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md` | **Interactions API** | `https://ai.google.dev/gemini-api/docs/interactions` | `2026-11-24` | Stateful `store: true` / `previous_interaction_id` vs. stateless steps. |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md`, `shared/overlap-and-porting.md` | **Structured Outputs** | `https://ai.google.dev/gemini-api/docs/structured-outputs` | `2026-11-24` | `response_mime_type`, `response_json_schema`, Pydantic/Zod. |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md` | **Function Calling** | `https://ai.google.dev/gemini-api/docs/function-calling` | `2026-11-24` | Tool declarations, parallel calls, signature continuity. |
| `gemini/core.md`, `gemini/gemini-4-hydrogen.md` | **Context Caching** | `https://ai.google.dev/gemini-api/docs/caching` | `2026-11-24` | Implicit caching rules (`>=4,096` tokens on Gemini 4). |
| `gemini/core.md` | **DeepMind Model Cards Hub** | `https://deepmind.google/models` | `2026-11-24` | Index to DeepMind model cards. |
| `gemini/gemini-4-carbon.md` | **Gemini 4 Carbon Card** | `https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-4-Carbon-Model-Card.pdf` | `2026-11-24` | Official DeepMind model card PDF. |
| `gemini/gemini-4-neon.md` | **Gemini 4 Neon Card** | `https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-4-Neon-Model-Card.pdf` | `2026-11-24` | Official DeepMind model card PDF. |
| `gemini/gemini-4-hydrogen.md` | **Gemini 4 Hydrogen Card** | `https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-4-Hydrogen-Model-Card.pdf` | `2026-11-24` | Official DeepMind model card PDF. |
| `gemini/gemini-4-argon.md` | **Gemini 4 Argon Card** | `https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-4-Argon-Model-Card.pdf` | `2026-11-24` | Official DeepMind model card PDF. |
| `gemini/gemini-3-8-flash.md` | **Gemini 3.8 Flash Card** | `https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-3-8-Flash-Model-Card.pdf` | `2026-11-24` | Official DeepMind model card PDF. |

## 5. OpenAI API Docs (`openai/*`, `[Vendor]`)

| Reference File(s) | Model / Topic | Exact URL | Fetched | Notes |
| --- | --- | --- | --- | --- |
| `openai/core.md`, `openai/gpt-6-*.md`, `shared/model-delta-matrix.md` | **OpenAI Models** | `https://platform.openai.com/docs/models` | `2026-11-30` | `gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6.1-sol`, `gpt-6.1-terra`, `gpt-6-luna` limits. |
| `openai/core.md`, `shared/model-delta-matrix.md` | **Prompting Guide** | `https://platform.openai.com/docs/guides/prompting` | `2026-11-30` | Brief-style structure, literal execution, zero-shot first, delimiters. |
| `openai/core.md`, `openai/gpt-6-*.md`, `shared/model-delta-matrix.md` | **Reasoning Models** | `https://platform.openai.com/docs/guides/reasoning` | `2026-11-30` | `reasoning.effort` (`low`–`max`), `text.verbosity`, unsupported `temperature`/`top_p`. |
| `openai/core.md`, `shared/model-delta-matrix.md` | **Responses API** | `https://platform.openai.com/docs/api-reference/responses` | `2026-11-30` | GPT-6.2 `developer`-first caching, static prefix & `previous_response_id` reasoning persistence. |
| `openai/core.md`, `openai/gpt-6-luna.md` | **Structured Outputs** | `https://platform.openai.com/docs/guides/structured-outputs` | `2026-11-30` | `text.format` `json_schema` and CFG adherence. |

## 6. Agent Plugins 1.0.0 & Agent Skills Specifications (`[Vendor]`)

| Spec Artifact | Exact Fetched URL | Fetched |
| --- | --- | --- |
| **Agent Plugins Specification** | `https://agent-plugins.org/specification` | `2026-11-24` |
| **Agent Plugins Schemas Overview** | `https://agent-plugins.org/schemas` | `2026-11-24` |
| **Plugin Schema v1.0.0** | `https://agent-plugins.org/schemas/1.0.0/plugin.schema.json` | `2026-11-24` |
| **Build an Agent Plugin Guide** | `https://agent-plugins.org/plugin-authors/build-an-agent-plugin` | `2026-11-24` |
| **Plugin Manifest Reference** | `https://agent-plugins.org/plugin-authors/manifest` | `2026-11-24` |
| **Plugin Skills Authoring** | `https://agent-plugins.org/plugin-authors/skills` | `2026-11-24` |
| **Compatible Clients** | `https://agent-plugins.org/compatible-clients` | `2026-11-24` |
| **Agent Skills Specification** | `https://agentskills.io/specification.md` | `2026-11-24` |
| **MCP Servers Authoring** | `https://agent-plugins.org/plugin-authors/mcp-servers` | `2026-11-24` |
| **Client Extensions Authoring** | `https://agent-plugins.org/plugin-authors/client-extensions` | `2026-11-24` |

## 7. Model Lifecycle & Deprecation Policy `[General]`

1. **Family placement:** Proprietary API models live under `claude/`, `openai/`, or `gemini/`; downloadable/self-hosted weights (including `gpt-oss` and `inkling`) live under `open-weight/`. New proprietary vendor directories are created only once at least one verified model card exists.
2. **Onboarding requirements:** Every new model card must have `name` + `covers` frontmatter, `[Claude docs]` / `[Vendor]` / `[General]` / `unverified` provenance tags, matching `SOURCES.md` URLs + `Fetched` dates, registration in both `SKILL.md` tables and `shared/model-delta-matrix.md`, and a synchronized plugin version bump.
3. **Active → Legacy tiering:** Move superseded models into `<family>/legacy.md` (retaining only behavioral deltas, breaking API changes, rescue snippets, and migration paths) when a direct successor ships, the vendor marks the model legacy, or `Fetched` exceeds **90 days** without re-verification.
4. **Deprecation & removal:** Retain deprecated entries in `<family>/legacy.md` for **at least 90 days** post-vendor EOL (or **180 days** of ecosystem inactivity for superseded open-weight checkpoints). Remove only after the grace window elapses and migration notes are preserved in `shared/overlap-and-porting.md` or `<family>/legacy.md`.
