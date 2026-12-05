# Agentic Marketplace

Multi-harness Agent Plugins `1.0.0` monorepo that separates authoring source (`plugins/<name>/`), portable packages (`plugins/<name>/agent-plugin/`), reusable target adapters (`build/adapters/<target>/`), and generated distribution artifacts (`dist/<plugin>/<target>/` and `marketplaces/`).

## What's New

- **Local Provider-Agnostic Skill Evals (`evals/`):** Added a Promptfoo evaluation suite ([evals/promptfooconfig.yaml](evals/promptfooconfig.yaml)) with mocked tool execution ([evals/skill-agent-provider.mjs](evals/skill-agent-provider.mjs)) and `llm-rubric` grading ([evals/openai-grader-provider.mjs](evals/openai-grader-provider.mjs)) that runs against any OpenAI-compatible `/v1/chat/completions` endpoint (Ollama, vLLM, `llama-server`, LM Studio, OpenAI, OpenRouter, etc.). See [evals/README.md](evals/README.md).
- **`prompt-creator` Author-Only Boundary (`v1.5.1`):** Updated `prompt-creator` (`SKILL.md`, `references/authoring-guide.md`, and `references/checklist.md`) so it authors prompts encoding user-supplied goals, file paths, and URLs instead of executing the target task or running domain/codebase/web research itself.
- **Inkling 2 Mini Reference Guide (`v1.5.0`):** Added [22-inkling.md](plugins/prompt-engineering/agent-plugin/skills/prompt-creator/references/pack/22-inkling.md) covering `thinkingmachines/Inkling-2-Mini` and `mlx-community/Inkling-2-Mini-oQ4e-mtp` (looped-layer MoE architecture, `reasoning_effort`, special tokens, vLLM/oMLX serving, and documented agentic limitations), and updated skill routing tables and [10-model-delta-matrix.md](plugins/prompt-engineering/agent-plugin/skills/prompt-creator/references/pack/10-model-delta-matrix.md).
- **OpenCode CLI & Pi Coding Agent Adapters + npm Publishing:** Added `opencode.opencode.cli` (v2 `{ id, setup }` plugin entrypoint) and `earendil.pi.package` adapters under [build/adapters/](build/adapters/), alongside `corepack pnpm publish:npm` ([build/publish.ts](build/publish.ts)) and [.github/workflows/publish-npm.yml](.github/workflows/publish-npm.yml) for OIDC Trusted Publishing.
- **`dockhand-gitops` Runtime Updates (`v1.0.2`):** Updated the Pi MCP extension to read `DOCKHAND_MCP_URL` and `DOCKHAND_MCP_AUTH_TOKEN` from `process.env` (skipping registration when `DOCKHAND_MCP_URL` is unset) and aligned the OpenCode v2 plugin entrypoint.

## Plugins

| Plugin | Version | Description | Docs |
| --- | --- | --- | --- |
| `dockhand-gitops` | `1.0.5` | Multi-host GitOps Docker stack validation and confirmation-gated container lifecycle management via `mcp-dockhand`. | [plugins/dockhand-gitops/README.md](plugins/dockhand-gitops/README.md) |
| `prompt-engineering` | `1.9.1` | Self-contained Prompting Reference Pack and progressive-disclosure `prompt-creator` & `skill-creator` skills for Claude, OpenAI GPT-6, Google Gemini, and open-weight models. | [plugins/prompt-engineering/README.md](plugins/prompt-engineering/README.md) |

## Installing Plugins

Built, self-contained packages live under `dist/<plugin>/<target>/` and root marketplace catalogs (`.github/plugin/marketplace.json`, `.claude-plugin/marketplace.json`, `.cursor-plugin/marketplace.json`, `.agents/plugins/marketplace.json`), so end users can install directly from GitHub or npm without cloning or building:

| Harness | Install Command |
| --- | --- |
| **GitHub Copilot CLI** | `copilot plugin marketplace add AngryThundrWafl/agentic-marketplace` then `copilot plugin install prompt-engineering@agentic-marketplace` (or `dockhand-gitops@agentic-marketplace`) |
| **Claude Code CLI** | `/plugin marketplace add AngryThundrWafl/agentic-marketplace` then `/plugin install prompt-engineering@agentic-marketplace` (or `dockhand-gitops@agentic-marketplace`) |
| **Cursor / Codex** | Import `AngryThundrWafl/agentic-marketplace` (discovers `.cursor-plugin/marketplace.json` / `.agents/plugins/marketplace.json`) |
| **Google Antigravity** | `agy plugin install https://github.com/AngryThundrWafl/agentic-marketplace/tree/main/dist/prompt-engineering/google.antigravity.app` (or `.../dist/dockhand-gitops/google.antigravity.app`) |
| **Pi Coding Agent** | `pi install npm:@angrythundrwafl/prompt-engineering` (or `npm:@angrythundrwafl/dockhand-gitops`) |
| **OpenCode CLI** | `opencode plugin add @angrythundrwafl/prompt-engineering-opencode` (or `@angrythundrwafl/dockhand-gitops-opencode`) |

`dockhand-gitops` requires `DOCKHAND_MCP_URL` and `DOCKHAND_MCP_AUTH_TOKEN` (in Antigravity, it installs disabled until configured in `/plugin` or **Customizations > Installed**).

## Supported Targets

Registered in [capabilities/harnesses.yaml](capabilities/harnesses.yaml) and emitted by `build/adapters/`:

- `github.copilot.cli` (`agent-plugins-1.0`)
- `anthropic.claude-code.cli` (`claude-native`)
- `google.antigravity.app` (`antigravity-native`)
- `opencode.opencode.cli` (`opencode-native`)
- `earendil.pi.package` (`pi-package`)
- `openai.codex.cli` (registered in `capabilities/harnesses.yaml`)

## Quick Start

Requires Node.js `>= 22` and `corepack pnpm`.

```bash
# Run the full verification & build gate (typecheck, vitest, plugin validation, dist + marketplaces build)
corepack pnpm release-gate

# Run individual checks
corepack pnpm typecheck
corepack pnpm test
corepack pnpm validate:plugins
corepack pnpm build

# Run local skill evals against any OpenAI-compatible endpoint
OPENAI_BASE_URL="http://127.0.0.1:11434/v1" \
OPENAI_MODEL="qwen3:32b" \
npx promptfoo@latest eval -c evals/promptfooconfig.yaml --no-cache
```

## Documentation

- [AGENTS.md](AGENTS.md) — Agent workflow, commands, conventions, and safety boundaries.
- [docs/architecture.md](docs/architecture.md) — Three-roots separation, semantic preservation, and capability model.
- [docs/portable-contract.md](docs/portable-contract.md) — Agent Plugins `1.0.0` package rules.
- [docs/canonical-and-build.md](docs/canonical-and-build.md) — Canonical source, overrides, and build pipeline.
- [docs/harnesses.md](docs/harnesses.md) — Target adapters, capabilities registry, and permission matrices.
- [docs/testing.md](docs/testing.md) & [evals/README.md](evals/README.md) — Automated test suites and Promptfoo skill evals.
