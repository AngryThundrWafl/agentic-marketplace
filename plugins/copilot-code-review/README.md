# Copilot Code Review

Portable Agent Plugin (`1.0.0`) providing the `copilot-code-review` skill to request **GitHub Copilot online code reviews** during the pull request stage and curate **repository-level custom instructions** for Copilot code review.

Strictly scoped to GitHub Copilot PR code review; excludes Copilot cloud/coding agent workflows.

## Prerequisites

- `gh` CLI `v2.88.0+` authenticated to GitHub.com (for CLI PR review requests; `@copilot` reviewer assignment is not supported on GitHub Enterprise Server).
- A Copilot plan or organization policy enabling Copilot code review.

## Included Skills

| Skill | Purpose |
| --- | --- |
| `copilot-code-review` | Request/re-request Copilot PR reviews (`gh` CLI, REST API, UI, rulesets) and curate/audit `.github/copilot-instructions.md`, `.github/instructions/**/*.instructions.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, and `REVIEW.md`. |

## Installation

- **GitHub Copilot CLI / VS Code:** `copilot plugin install copilot-code-review@agentic-marketplace`
- **Claude Code CLI:** `/plugin install copilot-code-review@agentic-marketplace`
- **Google Antigravity:** `agy plugin install https://github.com/AngryThundrWafl/agentic-marketplace/tree/main/dist/copilot-code-review/antigravity`
- **OpenAI Codex:** Discovered via `.agents/plugins/marketplace.json` (`./dist/copilot-code-review/portable`)
- **Cursor:** Discovered via `.cursor-plugin/marketplace.json` (`./dist/copilot-code-review/portable`)

See [CHANGELOG.md](CHANGELOG.md) for release notes.
