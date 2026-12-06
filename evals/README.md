# Skill Evals (Promptfoo: OpenAI-Compatible, Anthropic Claude, and GitHub Copilot)

This directory contains a provider-agnostic Promptfoo evaluation suite for the skills in `plugins/`. Both the multi-turn skill agent (`evals/skill-agent-provider.mjs`) and the `llm-rubric` grader (`evals/openai-grader-provider.mjs`) route through `evals/transports/` and share the same `read_skill_file` and per-plugin MCP mock harness.

## Prerequisites

- Node.js `>= 22`
- One of:
  - Any OpenAI-compatible `/v1/chat/completions` endpoint (Ollama, vLLM, `llama-server`, LM Studio, OpenAI, OpenRouter, etc.)
  - An Anthropic API key (`ANTHROPIC_API_KEY`) for Claude
  - GitHub Copilot CLI / `@github/copilot-sdk` authenticated via `COPILOT_GITHUB_TOKEN`, `GH_TOKEN`, `GITHUB_TOKEN`, or `copilot login`

## Environment Variables

### Provider Selection
| Variable | Required | Description |
| --- | --- | --- |
| `EVAL_PROVIDER` | No | Transport for the skill agent: `openai` (default), `anthropic` (`claude`), or `copilot` (`github-copilot`) |
| `EVAL_GRADER_PROVIDER` | No | Optional separate transport for `llm-rubric` grading (defaults to `EVAL_PROVIDER`) |
| `EVAL_MODEL` | No | Optional unified model override across providers |
| `EVAL_GRADER_MODEL` | No | Optional unified grader model override |
| `EVAL_MAX_TURNS` | No | Max tool-calling turns per case for stateless HTTP transports (default `6`; each turn is one model call and the final answer consumes a turn) |
| `EVAL_TEMPERATURE` | No | Optional sampling temperature override (falls back to `OPENAI_TEMPERATURE`) |

### OpenAI-Compatible (`EVAL_PROVIDER=openai`, default)
| Variable | Required | Description |
| --- | --- | --- |
| `OPENAI_MODEL` | No* | Model ID exposed by your endpoint (e.g. `qwen3:32b`, `gpt-4.1`); auto-discovered from `GET ${baseUrl}/models` when `OMLX_URL` or `OPENAI_BASE_URL` is set |
| `OPENAI_BASE_URL` | No | Base URL or `host:port` (`https://` and `/v1` are added if omitted; defaults to `OMLX_URL` if set, otherwise `https://api.openai.com/v1`) |
| `OPENAI_API_KEY` | No | Bearer token (falls back to `OMLX_API_KEY` when using `OMLX_URL`; optional for local servers without auth) |
| `OPENAI_GRADER_MODEL` | No | Optional separate model ID for `llm-rubric` grading (defaults to `OPENAI_MODEL`) |
| `OPENAI_TIMEOUT_MS` | No | Request timeout in ms (default `300000`) |

### Anthropic Claude (`EVAL_PROVIDER=anthropic`)
| Variable | Required | Description |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | Yes | Anthropic API key |
| `ANTHROPIC_MODEL` | Yes | Claude model ID (e.g. `claude-haiku-4-5`) |
| `ANTHROPIC_GRADER_MODEL` | No | Optional separate grader model ID (defaults to `ANTHROPIC_MODEL`) |
| `ANTHROPIC_BASE_URL` | No | Base URL override (default `https://api.anthropic.com/v1`) |
| `ANTHROPIC_MAX_TOKENS` | No | Max output tokens per turn (default `4096`) |

### GitHub Copilot (`EVAL_PROVIDER=copilot`)
| Variable | Required | Description |
| --- | --- | --- |
| `COPILOT_MODEL` | No | Copilot model ID (defaults to `claude-haiku-5.5`) |
| `COPILOT_GRADER_MODEL` | No | Optional separate grader model ID (defaults to `COPILOT_MODEL`) |
| `COPILOT_CLI_PATH` | No | Path to `copilot` binary if using a preinstalled CLI instead of the bundled SDK runtime |
| `COPILOT_GITHUB_TOKEN` / `GITHUB_TOKEN` | CI / Headless | Token with Copilot Requests permission (automatic in GitHub Actions with `copilot-requests: write`) |

`evals/openai-client.mjs` also expands `${VAR}` placeholders from your existing shell environment, so a gitignored `evals/.env.local` (copied from [evals/.env.example](.env.example)) can reference existing env vars without writing secrets to disk.

## Running Locally

### Run All Plugin Evals (Root Aggregator)
```bash
npx promptfoo@latest eval -c evals/promptfooconfig.yaml --no-cache
```

### Against GitHub Copilot (defaults to `claude-haiku-5.5`)
```bash
EVAL_PROVIDER=copilot \
npx promptfoo@latest eval -c evals/promptfooconfig.yaml --no-cache
```

### Against Anthropic Claude
```bash
EVAL_PROVIDER=anthropic \
ANTHROPIC_API_KEY="sk-ant-..." \
ANTHROPIC_MODEL="claude-haiku-4-5" \
npx promptfoo@latest eval -c evals/promptfooconfig.yaml --no-cache
```

### Against a local server (Ollama / vLLM / `llama-server`)
```bash
OPENAI_BASE_URL="http://127.0.0.1:11434/v1" \
OPENAI_MODEL="qwen3:32b" \
npx promptfoo@latest eval -c evals/promptfooconfig.yaml --no-cache
```

### Run a Single Plugin's Evals
```bash
npx promptfoo@latest eval -c plugins/dockhand-gitops/evals/promptfooconfig.yaml --no-cache
npx promptfoo@latest eval -c plugins/prompt-engineering/evals/promptfooconfig.yaml --no-cache
```

### View Results Matrix
```bash
npx promptfoo@latest view
```
