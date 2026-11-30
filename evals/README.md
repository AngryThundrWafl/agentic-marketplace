# Local Skill Evals (Promptfoo + Any OpenAI-Compatible Model)

This directory contains a provider-agnostic Promptfoo evaluation suite for the skills in `plugins/`. Nothing here depends on a specific vendor CLI or hardcoded private endpoint.

## Prerequisites

- Node.js `>= 22`
- Any OpenAI-compatible `/v1/chat/completions` endpoint (Ollama, vLLM, `llama-server`, LM Studio, OpenAI, OpenRouter, etc.)

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `OPENAI_MODEL` | Yes | Model ID exposed by your endpoint (e.g. `qwen3:32b`, `gpt-4.1`) |
| `OPENAI_BASE_URL` | No | Base URL or `host:port` (`https://` and `/v1` are added if omitted; defaults to `https://api.openai.com/v1`) |
| `OPENAI_API_KEY` | No | Bearer token (optional for local servers without auth) |
| `OPENAI_GRADER_MODEL` | No | Optional separate model ID for `llm-rubric` grading (defaults to `OPENAI_MODEL`) |
| `OPENAI_TEMPERATURE` | No | Optional sampling temperature override |
| `OPENAI_TIMEOUT_MS` | No | Request timeout in ms (default `120000`) |
| `EVAL_MAX_TURNS` | No | Max tool-calling turns per case (default `8`) |

`evals/openai-client.mjs` also expands `${VAR}` placeholders from your existing shell environment, so a gitignored `evals/.env.local` (copied from [evals/.env.example](.env.example)) can reference existing env vars without writing secrets to disk.

## Running Locally

### Using a gitignored `evals/.env.local`
```bash
npx promptfoo@latest eval -c evals/promptfooconfig.yaml --env-file evals/.env.local --no-cache
```

### Against a local server (Ollama / vLLM / `llama-server`)
```bash
OPENAI_BASE_URL="http://127.0.0.1:11434/v1" \
OPENAI_MODEL="qwen3:32b" \
npx promptfoo@latest eval -c evals/promptfooconfig.yaml --no-cache
```

### Against a hosted OpenAI-compatible API
```bash
OPENAI_API_KEY="sk-..." \
OPENAI_MODEL="gpt-4.1" \
npx promptfoo@latest eval -c evals/promptfooconfig.yaml --no-cache
```

### View Results Matrix
```bash
npx promptfoo@latest view
```
