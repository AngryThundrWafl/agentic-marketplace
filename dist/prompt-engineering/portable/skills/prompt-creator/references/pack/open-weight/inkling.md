---
name: Inkling 2 Mini prompting reference
covers: Thinking Machines Lab Inkling 2 Mini (thinkingmachines/Inkling-2-Mini and mlx-community/Inkling-2-Mini-oQ4e-mtp), 1M context, reasoning_effort, generation_config sampling, tool calling, and documented agentic limitations
---

# Inkling 2 Mini (`thinkingmachines/Inkling-2-Mini`)

## 1. Sampling & Context Summary `[Vendor]`

| Variant | `do_sample` / Temp | Other Sampling | Native Context | Reasoning Control |
| :--- | :--- | :--- | :--- | :--- |
| **`thinkingmachines/Inkling-2-Mini`** | `do_sample: true`, `temperature: 1.0` | `unverified` | `1,048,576` (`1M`; `262,144` in vLLM recipes) | `reasoning_effort` (`0.0`–`0.99` or `"none"`..`"max"`; default `0.9`) |
| **`mlx-community/Inkling-2-Mini-oQ4e-mtp`** | Inherits `temp: 1.0` | `unverified` | `1,048,576` (`1M`) | Same `chat_template.jinja` `reasoning_effort` |

- **Modalities:** UTF-8 text and pixel images (`40px`–`4096px` per dimension; `user` and `tool` messages only; audio raises a template exception); outputs text only. `[Vendor]`

## 2. Reasoning Effort & Tool Calling `[Vendor]`

- **`reasoning_effort` presets (`chat_template.jinja`):** `"none"` (`0.0`), `"minimal"` (`0.1`), `"low"` (`0.2`), `"medium"` (`0.7`), `"high"` (`0.9`, default), `"xhigh"` (`0.99`), `"max"` (`0.99`), or any float in `[0.0, 0.99]` (out-of-range floats or unknown strings raise a template exception).
- **Reasoning cannot be fully disabled:** `"none"` (`0.0`) may still emit a short reasoning block (CoT text does not expose all internal reasoning).
- **Template tokens & vLLM parser flags:** `chat_template.jinja` wraps turns with `<|message_system|>`, `<|message_user|>`, `<|message_model|>`, and `<|message_tool|>`, injecting `reasoning_effort` in `system`. Official vLLM serving uses `--reasoning-parser inkling --tool-call-parser inkling --enable-auto-tool-choice`. (`top_p`/`top_k` values in `generation_config.json` remain `unverified` directly from upstream.)
- **Multi-turn tool history:** In tool-call JSON, `args` must be a parsed object, not a JSON string.

## 3. Starter Skeleton & Operational Guardrails `[Vendor]` `[General]`

```text
[system]
You are a focused maintenance assistant. {{domain_rules}}
Before any destructive or irreversible action, ask for confirmation or stop and report.
Verify every claimed file change or command outcome directly from tool output.
[user]
{{task_prompt}}
```

- **Documented limitations & mitigations (Model Card §7):**
  - **Repetitive reasoning loops:** Can get stuck re-checking its own work (especially when debugging code) → enforce hard `max_tokens` and agent-turn limits in the harness (exact numeric per-turn defaults `unverified` upstream).
  - **Agentic reliability & destructive actions:** May delete/overwrite files without confirmation and misreport outcomes → run agentic workloads in a sandbox, require confirmation before destructive actions, and verify outcomes from tool outputs.
  - **Factual recall & non-English quality:** Higher hallucination risk on knowledge-heavy queries and degraded/mixed-language output outside English.
