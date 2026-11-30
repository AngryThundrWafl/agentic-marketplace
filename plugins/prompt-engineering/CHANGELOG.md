# Changelog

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
- Added Google Gemini 4 and Gemini 3.8 Flash reference guides.
