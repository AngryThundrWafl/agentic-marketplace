# Changelog

## 1.10.1 (2026-12-06)
- Clarified `skill-creator/SKILL.md` Audit Mode to audit inline pasted drafts directly without attempting to open external paths outside the skill directory.

## 1.10.0 (2026-12-05)
- Relocated the single canonical Prompting Reference Pack into `agent-plugin/skills/prompt-creator/references/pack/` and updated `skill-creator/SKILL.md` links to `../prompt-creator/references/pack/...`, making `agent-plugin/` self-contained and valid as-is with zero build-time `SKILL.md` link rewriting.
- Synthesized `.antigravity-plugin/plugin.json` from `agent-plugin/plugin.json` + `meta.json` `antigravity` metadata and moved `assets/logo.svg` to the plugin authoring root, eliminating `overrides/`.
- Added `anysphere.cursor.ide` (`agent-plugins-1.0`) and `openai.codex.cli` (`agent-plugins-1.0`) targets sharing the single `portable` build.

## 1.9.1 (2026-12-05)
- Added bundled Antigravity plugin icon (`overrides/google.antigravity.app/assets/logo.svg` + `"logo"` in `.antigravity-plugin/plugin.json`) and included `README.md` and `LICENSE` in the emitted `google.antigravity.app` package so `agy plugin validate --strict` passes with zero warnings.
- Enabled `sharedDir: "references/pack"` in `meta.json` so built packages emit one shared `references/pack/` directory per target (`../../references/pack/` from each `SKILL.md`) instead of duplicating the 30-file pack across both skills.

## 1.9.0 (2026-12-04)
- **Claude (`claude/`):** Added prompt-caching prefix order/breakpoints/`512`-token floor/TTL rules, vision/PDF/Files API/native Citations limits, 3–4+ sentence tool descriptions/`input_examples`/`disable_parallel_tool_use` placement (`claude/core.md`), Tool Search + Programmatic Tool Calling (`allowed_callers`) + server compaction/context editing/Memory tool (`claude/templates.md`), Advisor tool (`sonnet-5-5.md`, `haiku-5-5.md`), Fast Mode `speed: "fast"` (`fable-5-2.md`, `opus-5-5.md`), and removed 2-hop cross-links from `claude/core.md` §8.
- **OpenAI (`openai/`):** Added `prompt_cache_key`/`prompt_cache_options` (`1,024` floor), ZDR encrypted reasoning replay, assistant `phase`, `truncation`/Compaction (`context_management`, `/responses/compact`), `strict: true` JSON schema limits, and static `tools` + `allowed_tools`/`defer_loading` (`openai/core.md`); resolved `unverified` `reasoning.effort` (`none`–`max`) on `gpt-6-1-terra.md` and `gpt-6-luna.md`; documented HTTP `400` on `none`/`minimal` and `apply_patch` coding guidance on `gpt-6-2-astra.md` and `gpt-6-2-sol.md`.
- **Google Gemini (`gemini/`):** Added `32K` non-streaming vs `64K` streaming caps + `continuationToken`, Interactions retention/`store=false`/`system_input`, parallel vs sequential `thought_signature` rules, `media_resolution` token math, `functionCallingConfig.mode` (`VALIDATED`), `propertyOrdering` + JSON FSM limits, and consistent-delimiter guidance (`gemini/core.md`); resolved `unverified` caching and `thinking_level` gaps on `gemini-4-carbon.md`, `gemini-4-argon.md`, `gemini-4-neon.md`, and `gemini-3-8-flash.md`.
- **Open-Weight (`open-weight/`):** Documented R1 zero-shot rule and R1-0528 `128K` ctx + native JSON/tool tokens (`deepseek-r1.md`); added `<tools>`/`<tool_call>` wire format and `Qwen3.5` (`397B-A17B`, `27B`, `9B`, incl. coding `presence_penalty=0.0`) (`qwen3.md`); resolved `gpt-oss` `1.0`/`1.0` sampling, `128K` context, and `browser.*` sub-tools (`gpt-oss.md`); added exact Llama 4 HF slugs, `3.3`/`4-Scout` sampling defaults, and Llama 4 multimodal/tool deltas (`llama.md`); added Inkling role tokens and vLLM parser flags (`inkling.md`).
- **Shared, Skills & Provenance (`shared/`, `skills/`, `SOURCES.md`):** Fixed `gemini-4-argon` `xhigh` discrepancy and synced `model-delta-matrix.md` + `overlap-and-porting.md`; broadened `evals-and-latency.md` (pairwise A/B, bias/calibration, trace grading) and `guardrails.md` (hierarchy, exposure vs approval, Claude `stop_details`, Gemini `safety_settings`, removed 2-hop link); updated `prompt-creator` and `skill-creator` guides/checklists with trace grading, source-family/era recording on migration, literal `PASS`/`FAIL`/`N/A` audit rubric formatting, PEP 723/non-interactive CLI scripts, `evals/evals.json`, train/val trigger splits, and Agent Plugins v1.0.0 containment/MCP checks.

## 1.8.2 (2026-12-02)
- Removed 2-hop markdown links from `skills/skill-creator/references/authoring-guide.md` (`checklist.md`) and shared model cards (`references/gemini/gemini-4-*.md`, `references/openai/gpt-6-*.md` → `core.md`) so all companion guides and model cards remain strict 0-hop leaf nodes routed from `SKILL.md`.

## 1.8.1 (2026-12-01)
- Fixed Gemini 4 `thinking_level` range in `references/shared/overlap-and-porting.md` from `minimal`–`high` to `low`–`xhigh` so it matches `references/gemini/core.md`, `references/gemini/gemini-4-hydrogen.md`, and `references/shared/model-delta-matrix.md`.
- Updated stale pre-v1.8.0 numeric file references in `SOURCES.md` and `references/claude/templates.md` to current family paths, and fixed the skipped section numbering in `references/claude/core.md` (`## 1.`–`## 7.`).

## 1.8.0 (2026-12-01)
- Restructured `references/` into per-family subdirectories (`claude/`, `openai/`, `gemini/`, `open-weight/`, and `shared/`) and removed brittle global numeric prefixes (`01`–`23`).
- Split `20-gemini-4.md` into `gemini/core.md` plus per-model cards (`gemini-4-carbon.md`, `gemini-4-neon.md`, `gemini-4-hydrogen.md`, `gemini-4-argon.md`), and split `23-openai-gpt.md` into `openai/core.md` plus per-model cards (`gpt-6-2-astra.md`, `gpt-6-2-sol.md`, `gpt-6-1-terra.md`, `gpt-6-luna.md`).
- Updated `prompt-creator/SKILL.md`, `skill-creator/SKILL.md`, `README.md`, `SOURCES.md`, and `tests/schema-and-containment.test.ts` for recursive per-family reference packing, and documented the model onboarding, legacy-tiering, and 90-day post-EOL deprecation policy in `SOURCES.md`.

## 1.7.1 (2026-11-30)
- Completed adversarial prompt-systems audit across `prompt-creator`, `skill-creator`, `references/pack/`, `SOURCES.md`, and plugin manifests: stripped redundant `source:`/`fetched:` frontmatter, repeated `Tags:` legends, and `pack/README.md` from `agent-plugin/`; compressed verbose prose into decision tables and surface-scoped gates; fixed `10-model-delta-matrix.md` → `15-legacy-models.md` routing; aligned manifests with OpenAI GPT-6; and added a `prompt-creator`/`skill-creator` pack parity test.

## 1.7.0 (2026-11-30)
- Audited and streamlined `prompt-creator`, `skill-creator`, and all `references/pack/` leaf guides for active agentic execution: removed harness-handled plumbing, SDK client boilerplate, redundant intra-file summaries, and trailing `unverified` gap dumps; compressed dense prose into decision tables and surface-conditional binary gates.
- Relocated `references/pack/sources.md` out of agent-loaded skill directories to [`SOURCES.md`](SOURCES.md) and removed `sources.md` from `SKILL.md` routing tables.
- Deduplicated `README.md` changelog into `CHANGELOG.md` and reconciled full `1.0.0`–`1.7.0` release history.

## 1.6.0 (2026-11-30)
- Added OpenAI GPT-6 series leaf reference guide (`23-openai-gpt.md`) covering `gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6.1-sol`, `gpt-6.1-terra`, and `gpt-6-luna`, and updated `SKILL.md` routing tables, `10-model-delta-matrix.md`, `sources.md`, and `README.md`.

## 1.5.1 (2026-11-30)
- Refined `prompt-creator` (`SKILL.md`, `references/authoring-guide.md`, and `references/checklist.md`) with an explicit author-only boundary so the prompt creator encodes user-supplied tasks, examples, and research steps into the target prompt instead of executing the target task or running domain/codebase/web research itself.

## 1.5.0 (2026-11-26)
- Added Thinking Machines Lab Inkling 2 Mini leaf reference guide (`22-inkling.md`) covering `thinkingmachines/Inkling-2-Mini` and `mlx-community/Inkling-2-Mini-oQ4e-mtp`, and updated `SKILL.md` routing tables, `10-model-delta-matrix.md`, `sources.md`, and `README.md`.

## 1.4.2 (2026-11-26)
- Updated emitted OpenCode v2 plugin `index.js` entrypoint to export `{ id, setup }`.

## 1.4.1 (2026-11-26)
- Updated `skill-creator` verification checklist to accept `<plugin-root>` for `agy plugin validate`.

## 1.4.0 (2026-11-25)
- Migrated into `agentic-marketplace` Rule 0 layout (`agent-plugin/` portable root with self-contained skill `references/pack/` + `overrides/google.antigravity.app/`).
- Added Google Gemini 4 (`20-gemini-4.md`) and Gemini 3.8 Flash (`21-gemini-3-8-flash.md`) reference guides.

## 1.3.0 (2026-11-24)
- Rewrote both skill `description`s in third person with concrete trigger keywords, added Audit Mode to `skill-creator/SKILL.md`, and added gates for third-person descriptions, freedom vs. fragility, and >100-line TOCs.

## 1.2.0 (2026-11-24)
- Folded open-weight starter skeletons from `04-templates.md` into per-family leaf guides (`16`–`19`), scoping `04-templates.md` to Claude starter skeletons.

## 1.1.0 (2026-11-24)
- Flattened both skills to strict one-level-deep progressive disclosure under `skills/<name>/references/` and split `02-open-weight.md` into `16`–`19`.

## 1.0.0 (2026-11-24)
- Initial release of `prompt-engineering` plugin with `skill-creator`, `prompt-creator`, and the Prompting Reference Pack.
