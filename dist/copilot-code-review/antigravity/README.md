# Copilot Code Review

Portable Agent Plugin (`2.0.0`) providing the `copilot-code-review` skill to create, refactor, and audit **repository-curated custom instructions** for GitHub Copilot code review.

Strictly scoped to local repository custom instructions (`.github/copilot-instructions.md`, `.github/instructions/**/*.instructions.md`, `REVIEW.md`, and alignment with `AGENTS.md`, `CLAUDE.md`, and `GEMINI.md`); excludes triggering PR reviews or Copilot cloud/coding agent workflows.

## Prerequisites

- Local filesystem read/write access to the target repository (no CLI tools or network access required).

## Included Skills

| Skill | Purpose |
| --- | --- |
| `copilot-code-review` | Inspect repository stack, architecture boundaries, and high-risk paths, then author or audit `.github/copilot-instructions.md`, `.github/instructions/**/*.instructions.md`, and `REVIEW.md` aligned with `AGENTS.md`, `CLAUDE.md`, and `GEMINI.md`. |

## Sample Prompts

- `Inspect this repository and create .github/copilot-instructions.md tailored to its stack and architecture.`
- `Create path-specific .github/instructions/*.instructions.md files with applyTo globs for high-risk directories.`
- `Audit existing Copilot review instructions and align them with AGENTS.md, CLAUDE.md, GEMINI.md, and REVIEW.md.`

## Installation

- **GitHub Copilot CLI / VS Code:** `copilot plugin install copilot-code-review@agentic-marketplace`
- **Claude Code CLI:** `/plugin install copilot-code-review@agentic-marketplace`
- **Google Antigravity:** `agy plugin install https://github.com/AngryThundrWafl/agentic-marketplace/tree/main/dist/copilot-code-review/antigravity`
- **OpenAI Codex:** Discovered via `.agents/plugins/marketplace.json` (`./dist/copilot-code-review/portable`)
- **Cursor:** Discovered via `.cursor-plugin/marketplace.json` (`./dist/copilot-code-review/portable`)

See [CHANGELOG.md](CHANGELOG.md) for release notes.
