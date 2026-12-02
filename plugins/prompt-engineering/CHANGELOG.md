# Changelog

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
