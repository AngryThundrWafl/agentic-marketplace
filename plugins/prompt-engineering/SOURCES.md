# Reference Pack Source Provenance

Tags: `[Claude docs]` = Anthropic Platform documentation. `[Vendor]` = Google Gemini, DeepSeek, Qwen, OpenAI, Thinking Machines, and Meta documentation/model cards. `[General]` = pack provenance/maintenance rules. `unverified` = absent from fetched sources.
Sources below were fetched between **`2026-11-24`** and **`2026-12-04`** (see per-row `Fetched` column). The distilled files under `references/` (materialized into `skills/*/references/pack/` at build time) are the committed runtime reference. `[General]`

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
| `claude/core.md` | `https://platform.claude.com/docs/en/build-with-claude/prompt-caching` | `2026-12-04` | Prefix order, `<=4` breakpoints, `512`-token floor, `5m`/`1h` TTLs. |
| `claude/core.md` | `https://platform.claude.com/docs/en/build-with-claude/vision` | `2026-12-04` | Image scaling (`1,568 px`/`2,576 px`), `<200 px` floor, query placement. |
| `claude/core.md` | `https://platform.claude.com/docs/en/build-with-claude/pdf-support` | `2026-12-04` | Page/size limits (`100`/`600` pages, `<=128 MB`), upright PDFs. |
| `claude/core.md` | `https://platform.claude.com/docs/en/build-with-claude/citations` | `2026-12-04` | Native `citations`, `cited_text` output exemption, `400` incompatibilities. |
| `claude/core.md` | `https://platform.claude.com/docs/en/build-with-claude/files-api` | `2026-12-04` | Reusable `file_id` uploads for documents/images. |
| `claude/core.md` | `https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools` | `2026-12-04` | 3–4+ sentence tool descriptions, namespacing, `input_examples`. |
| `claude/core.md` | `https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use` | `2026-12-04` | `tool_choice.disable_parallel_tool_use` placement & constraints. |
| `claude/templates.md` | `https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool` | `2026-12-04` | `tool_search_tool_regex`/`_bm25` + `defer_loading: true`. |
| `claude/templates.md` | `https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling` | `2026-12-04` | `allowed_callers: ["code_execution_20260120"]` sandboxed fan-out. |
| `claude/templates.md` | `https://platform.claude.com/docs/en/build-with-claude/compaction` | `2026-12-04` | Server compaction `compact-2026-01-12` & `instructions` replacement. |
| `claude/templates.md` | `https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand` | `2026-12-04` | `pause_after_compaction` turn inspection/re-injection. |
| `claude/templates.md` | `https://platform.claude.com/docs/en/build-with-claude/context-editing` | `2026-12-04` | `clear_tool_uses_20250919`, `clear_thinking_20251015`, cache trade-offs. |
| `claude/templates.md` | `https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool` | `2026-12-04` | `/memories` auto-protocol, path containment, injection sanitization. |
| `shared/guardrails.md` | `https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons` | `2026-12-04` | `stop_reason: "refusal"` + `stop_details` schema & context reset. |
| `shared/guardrails.md` | `https://platform.claude.com/docs/en/managed-agents/permission-policies` | `2026-12-04` | `deny` → `ask` → `allow` policy evaluation. |
| `shared/guardrails.md` | `https://platform.claude.com/docs/en/agents-and-tools/mcp-connector` | `2026-12-04` | MCP tool exposure vs. approval controls. |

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
| `claude/sonnet-5-5.md`, `claude/haiku-5-5.md` | `https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool` | `2026-12-04` | `advisor_20260301` (`advisor-tool-2026-03-01`) |
| `claude/fable-5-2.md`, `claude/opus-5-5.md` | `https://platform.claude.com/docs/en/build-with-claude/fast-mode` | `2026-12-04` | `speed: "fast"` (`fast-mode-2026-02-01`) |

*(Cross-referenced cookbook URL cited in source docs: `https://platform.claude.com/cookbook/multimodal-crop-tool` — not separately fetched.)* `[Claude docs]`

## 3. Open-Weight Model Cards & Format Docs (`open-weight/*`, `[Vendor]`)

| Reference File | Model / Spec | Exact URL | URL Provenance (`embedded` vs. `derived`) | Fetched |
| --- | --- | --- | --- | --- |
| `open-weight/deepseek-r1.md` | **DeepSeek-R1** | `https://huggingface.co/deepseek-ai/DeepSeek-R1` | **Embedded** directly in model card. | `2026-12-04` |
| `open-weight/deepseek-r1.md` | **DeepSeek-R1-0528** | `https://huggingface.co/deepseek-ai/DeepSeek-R1-0528` | **Derived** from card; embeds `https://github.com/deepseek-ai/DeepSeek-R1`. | `2026-12-04` |
| `open-weight/qwen3.md` | **Qwen3-235B-A22B** | `https://huggingface.co/Qwen/Qwen3-235B-A22B` | **Embedded** via `LICENSE` link in model card. | `2026-12-04` |
| `open-weight/qwen3.md` | **Qwen3-32B** | `https://huggingface.co/Qwen/Qwen3-32B` | **Embedded** via `LICENSE` link in model card. | `2026-11-24` |
| `open-weight/qwen3.md` | **Qwen3-235B-A22B-Instruct-2507** | `https://huggingface.co/Qwen/Qwen3-235B-A22B-Instruct-2507` | **Embedded** via `LICENSE` link in model card. | `2026-11-24` |
| `open-weight/qwen3.md` | **Qwen3-235B-A22B-Thinking-2507** | `https://huggingface.co/Qwen/Qwen3-235B-A22B-Thinking-2507` | **Embedded** via `LICENSE` link in model card. | `2026-11-24` |
| `open-weight/qwen3.md` | **Qwen3.5 (`27B`, `397B-A17B`, `9B`)** | `https://huggingface.co/Qwen/Qwen3.5-27B`, `https://huggingface.co/Qwen/Qwen3.5-397B-A17B`, `https://huggingface.co/Qwen/Qwen3.5-9B` | **Verified** via HF Qwen model cards. | `2026-12-04` |
| `open-weight/gpt-oss.md` | **OpenAI `gpt-oss-120b` & repo** | `https://huggingface.co/openai/gpt-oss-120b`, `https://github.com/openai/gpt-oss` | **Derived** from `model_id = "openai/gpt-oss-120b"` and official repo. | `2026-12-04` |
| `open-weight/gpt-oss.md` | **OpenAI `gpt-oss-20b`** | `https://huggingface.co/openai/gpt-oss-20b` | **Embedded** directly in model card. | `2026-11-24` |
| `open-weight/gpt-oss.md` | **Harmony Repo** | `https://github.com/openai/harmony` | **Embedded** directly in Harmony README. | `2026-11-24` |
| `open-weight/gpt-oss.md` | **Harmony Cookbook Guide** | `https://cookbook.openai.com/articles/openai-harmony` | **Embedded** in Harmony README. | `2026-12-04` |
| `open-weight/llama.md` | **Meta Llama 3.3 70B Instruct** | `https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct` | **Derived** from card (`generation_config.json`). | `2026-12-04` |
| `open-weight/llama.md` | **Llama 4 Prompt Format Docs** | `https://github.com/meta-llama/llama-models/blob/main/models/llama4/prompt_format.md` | **Verified** in `meta-llama/llama-models`. | `2026-12-04` |
| `open-weight/llama.md` | **Meta Llama 4 (`Scout` / `Maverick`)** | `https://huggingface.co/meta-llama/Llama-4-Scout-17B-16E-Instruct`, `https://huggingface.co/meta-llama/Llama-4-Maverick-17B-128E-Instruct` | **Verified** exact HF repo slugs (`generation_config.json` on `Scout`). | `2026-12-04` |
| `open-weight/inkling.md` | **Thinking Machines `Inkling-2-Mini`** | `https://huggingface.co/thinkingmachines/Inkling-2-Mini` | **Embedded** directly in model card (`README.md`, `generation_config.json`, `chat_template.jinja`). | `2026-12-04` |
| `open-weight/inkling.md` | **Inkling 2 Mini Announcement** | `https://thinkingmachines.ai/news/inkling-2-mini/` | **Embedded** in model card §6 and vLLM recipe. | `2026-11-26` |
| `open-weight/inkling.md` | **vLLM Inkling 2 Mini Recipe** | `https://recipes.vllm.ai/thinkingmachines/Inkling-2-Mini` | **Embedded** in model card §2 (vLLM link). | `2026-12-04` |
| `open-weight/inkling.md` | **oMLX `Inkling-2-Mini-oQ4e-mtp`** | `https://huggingface.co/mlx-community/Inkling-2-Mini-oQ4e-mtp` | **Embedded** directly in MLX quantized model card (`base_model: thinkingmachines/Inkling-2-Mini`). | `2026-11-26` |

## 4. Google Gemini API Docs & DeepMind Model Cards (`gemini/*`, `[Vendor]`)

| Reference File(s) | Model / Topic | Exact URL | Fetched | Notes |
| --- | --- | --- | --- | --- |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md`, `shared/overlap-and-porting.md`, `shared/model-delta-matrix.md` | **Gemini API Models** | `https://ai.google.dev/gemini-api/docs/models` | `2026-12-04` | Model IDs, limits, `thinking_level` per model, capabilities. |
| `gemini/core.md` | **Gemini 4 Guide** | `https://ai.google.dev/gemini-api/docs/gemini-4` | `2026-12-04` | `32K` sync / `64K` stream caps, `continuationToken`, `automatic_continuation`. |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md`, `shared/overlap-and-porting.md` | **Prompting Strategies** | `https://ai.google.dev/gemini-api/docs/prompting-strategies` | `2026-12-04` | Consistent delimiters (never mix XML + Markdown), positive framing. |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md`, `shared/overlap-and-porting.md`, `shared/model-delta-matrix.md` | **Gemini Thinking** | `https://ai.google.dev/gemini-api/docs/thinking` | `2026-12-04` | `thinking_level`, `include_thoughts`, `max_output_tokens`. |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md`, `shared/overlap-and-porting.md`, `shared/model-delta-matrix.md` | **Thought Signatures** | `https://ai.google.dev/gemini-api/docs/thought-signatures` | `2026-12-04` | Parallel first-call vs sequential `thoughtSignature` & `400` rules. |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md` | **Interactions API** | `https://ai.google.dev/gemini-api/docs/interactions` | `2026-12-04` | `store=true`/`false` retention, `previous_interaction_id`, `background=true`, `system_input`. |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md`, `shared/overlap-and-porting.md` | **Structured Outputs** | `https://ai.google.dev/gemini-api/docs/structured-outputs` | `2026-12-04` | `response_json_schema`, `propertyOrdering`, FSM `400` schema limits. |
| `gemini/core.md`, `gemini/gemini-3-8-flash.md` | **Function Calling** | `https://ai.google.dev/gemini-api/docs/function-calling` | `2026-12-04` | `AUTO`/`VALIDATED`/`ANY`/`NONE` modes, `allowedFunctionNames`. |
| `gemini/core.md`, `gemini/gemini-4-*.md`, `gemini/gemini-3-8-flash.md` | **Context Caching** | `https://ai.google.dev/gemini-api/docs/caching` | `2026-12-04` | Gemini 4 implicit-only (`>=4,096`); `3.8 Flash` implicit + explicit `caches.create`. |
| `gemini/core.md` | **Media Resolution & Video** | `https://ai.google.dev/gemini-api/docs/media-resolution`, `https://ai.google.dev/gemini-api/docs/video-understanding` | `2026-12-04` | `ultra_high`, per-modality token math (`280`/`560`/`1,120`, `70`/`280`, `25`/s). |
| `shared/guardrails.md` | **Gemini Safety Settings & Guidance** | `https://ai.google.dev/gemini-api/docs/safety-settings`, `https://ai.google.dev/gemini-api/docs/safety-guidance` | `2026-12-04` | `HarmCategory` thresholds, `promptFeedback.blockReason`, `finishReason: SAFETY`. |
| `gemini/core.md` | **DeepMind Model Cards Hub** | `https://deepmind.google/models` | `2026-11-24` | Index to DeepMind model cards. |
| `gemini/gemini-4-carbon.md` | **Gemini 4 Carbon Card** | `https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-4-Carbon-Model-Card.pdf` | `2026-11-24` | Official DeepMind model card PDF. |
| `gemini/gemini-4-neon.md` | **Gemini 4 Neon Card** | `https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-4-Neon-Model-Card.pdf` | `2026-11-24` | Official DeepMind model card PDF. |
| `gemini/gemini-4-hydrogen.md` | **Gemini 4 Hydrogen Card** | `https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-4-Hydrogen-Model-Card.pdf` | `2026-11-24` | Official DeepMind model card PDF. |
| `gemini/gemini-4-argon.md` | **Gemini 4 Argon Card** | `https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-4-Argon-Model-Card.pdf` | `2026-11-24` | Official DeepMind model card PDF. |
| `gemini/gemini-3-8-flash.md` | **Gemini 3.8 Flash Card** | `https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-3-8-Flash-Model-Card.pdf` | `2026-11-24` | Official DeepMind model card PDF. |

## 5. OpenAI API Docs (`openai/*`, `[Vendor]`)

| Reference File(s) | Model / Topic | Exact URL | Fetched | Notes |
| --- | --- | --- | --- | --- |
| `openai/core.md`, `openai/gpt-6-*.md`, `shared/model-delta-matrix.md` | **OpenAI Models** | `https://platform.openai.com/docs/models`, `https://platform.openai.com/docs/models/gpt-6.1-terra`, `https://platform.openai.com/docs/models/gpt-6-luna`, `https://platform.openai.com/docs/models/gpt-6.2-astra`, `https://platform.openai.com/docs/models/gpt-6.2-sol` | `2026-12-04` | `gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6.1-sol`, `gpt-6.1-terra`, `gpt-6-luna` `reasoning.effort` & limits. |
| `openai/core.md`, `shared/model-delta-matrix.md` | **Prompting Guide & Latest Model** | `https://platform.openai.com/docs/guides/prompting`, `https://platform.openai.com/docs/guides/latest-model` | `2026-12-04` | Brief-style structure, `phase` preservation, `none` → `400` on Astra/Sol. |
| `openai/core.md`, `openai/gpt-6-*.md`, `shared/model-delta-matrix.md` | **Reasoning & Compaction** | `https://platform.openai.com/docs/guides/reasoning`, `https://platform.openai.com/docs/guides/compaction` | `2026-12-04` | `reasoning.effort`, `reasoning.encrypted_content` (ZDR), `context_management` & `/responses/compact`. |
| `openai/core.md`, `shared/model-delta-matrix.md` | **Responses API & Prompt Caching** | `https://platform.openai.com/docs/api-reference/responses`, `https://platform.openai.com/docs/guides/prompt-caching` | `2026-12-04` | `developer`-first caching, `prompt_cache_key`, `prompt_cache_options`, `truncation`. |
| `openai/core.md`, `openai/gpt-6-luna.md` | **Structured Outputs, Tools & Coding** | `https://platform.openai.com/docs/guides/structured-outputs`, `https://platform.openai.com/docs/guides/function-calling`, `https://platform.openai.com/docs/guides/tools-tool-search`, `https://platform.openai.com/docs/guides/tools-apply-patch` | `2026-12-04` | `strict: true` schema limits, `allowed_tools`, `defer_loading`, `parallel_tool_calls`, `apply_patch` autonomy. |
| `shared/evals-and-latency.md`, `shared/guardrails.md` | **Evals, Trace Grading & Safety** | `https://platform.openai.com/docs/guides/evaluation-best-practices`, `https://platform.openai.com/docs/guides/trace-grading`, `https://platform.openai.com/docs/guides/agent-builder-safety` | `2026-12-04` | Pairwise A/B, judge bias/calibration, agent trace grading, `developer` hierarchy safety. |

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
| **Agent Skills Specification & Guides** | `https://agentskills.io/specification.md`, `https://agentskills.io/skill-creation/using-scripts`, `https://agentskills.io/skill-creation/evaluating-skills`, `https://agentskills.io/skill-creation/optimizing-descriptions`, `https://agentskills.io/skill-creation/best-practices` | `2026-12-04` |
| **MCP Servers Authoring & Schema** | `https://agent-plugins.org/plugin-authors/mcp-servers`, `https://agent-plugins.org/schemas/1.0.0/mcp.schema.json` | `2026-12-04` |
| **Client Extensions Authoring** | `https://agent-plugins.org/plugin-authors/client-extensions` | `2026-11-24` |

## 7. Model Lifecycle & Deprecation Policy `[General]`

1. **Family placement:** Proprietary API models live under `claude/`, `openai/`, or `gemini/`; downloadable/self-hosted weights (including `gpt-oss` and `inkling`) live under `open-weight/`. New proprietary vendor directories are created only once at least one verified model card exists.
2. **Onboarding requirements:** Every new model card must have `name` + `covers` frontmatter, `[Claude docs]` / `[Vendor]` / `[General]` / `unverified` provenance tags, matching `SOURCES.md` URLs + `Fetched` dates, registration in both `SKILL.md` tables and `shared/model-delta-matrix.md`, and a synchronized plugin version bump.
3. **Active → Legacy tiering:** Move superseded models into `<family>/legacy.md` (retaining only behavioral deltas, breaking API changes, rescue snippets, and migration paths) when a direct successor ships, the vendor marks the model legacy, or `Fetched` exceeds **90 days** without re-verification.
4. **Deprecation & removal:** Retain deprecated entries in `<family>/legacy.md` for **at least 90 days** post-vendor EOL (or **180 days** of ecosystem inactivity for superseded open-weight checkpoints). Remove only after the grace window elapses and migration notes are preserved in `shared/overlap-and-porting.md` or `<family>/legacy.md`.
