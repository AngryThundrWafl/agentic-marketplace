---
name: Qwen3 series prompting reference
covers: Qwen3-235B-A22B, Qwen3-32B, Qwen3-235B-A22B-Instruct-2507, Qwen3-235B-A22B-Thinking-2507, hybrid vs single-mode thinking, sampling presets, YaRN and DCA long context, history stripping, Qwen-Agent tool calling
---

# Qwen3 Series (`235B-A22B`, `32B`, `2507` Variants)

## 1. Sampling & Context Summary `[Vendor]`

| Variant / Mode | Temp | TopP | TopK | MinP | Presence Penalty | Native Context / Max Output | Thinking Control |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Qwen3** (`235B-A22B`, `32B`) thinking | `0.6` | `0.95` | `20` | `0` | `0`–`2` (opt.) | `32,768` (`131,072` YaRN) / `32,768` (`38,912` hard) | `enable_thinking=True` (default); `/think`, `/no_think` |
| **Qwen3** (`235B-A22B`, `32B`) non-thinking | `0.7` | `0.8` | `20` | `0` | `0`–`2` (opt.) | `32,768` (`131,072` YaRN) / `32,768` | `enable_thinking=False` (hard switch) |
| **Qwen3-235B-A22B-Instruct-2507** | `0.7` | `0.8` | `20` | `0` | `0`–`2` (opt.) | `262,144` (`1,010,000` DCA) / `16,384` | Non-thinking only (no `<think>` blocks) |
| **Qwen3-235B-A22B-Thinking-2507** | `0.6` | `0.95` | `20` | `0` | `0`–`2` (opt.) | `262,144` (`1,010,000` DCA) / `32,768` (`81,920` hard) | Thinking only (template injects `<think>`) |

*(Avoid greedy decoding `Temp=0` in thinking mode—causes severe degradation and repetition loops. High `presence_penalty` reduces repetitions but risks language mixing.)* `[Vendor]`

## 2. Hybrid vs. Single-Mode Thinking Controls `[Vendor]`

- **Qwen3-235B-A22B & Qwen3-32B:** Toggle reasoning via `tokenizer.apply_chat_template(..., enable_thinking=True|False)` (`True` default).
  - **Hard switch (`enable_thinking=False`):** Strictly disables reasoning, emits no `<think>...</think>` block, and ignores `/think` or `/no_think` tags.
  - **Soft switch (`enable_thinking=True`):** Append `/think` or `/no_think` in system or user messages turn-by-turn (latest wins; `<think>...</think>` still emitted empty on `/no_think`).
- **Qwen3-235B-A22B-Instruct-2507:** Non-thinking **only**; never emits `<think></think>` and does not need `enable_thinking=False`.
- **Qwen3-235B-A22B-Thinking-2507:** Thinking **only**; default template injects `<think>`, so raw completions contain only closing `</think>` (`151668`).

## 3. Context Scaling & History Hygiene `[Vendor]`

- **Long-context scaling:** Keep static YaRN disabled when contexts stay `<=32,768` tokens (degrades short-text performance). Extend base Qwen3 to `131,072` via static YaRN (`factor: 4.0`, or `2.0` for ~65K); extend `2507` variants (`262,144` native) to `1,010,000` via `config_1m.json` + DCA/MInference.
- **Multi-turn history:** Include **only** the final response in prior assistant turns (strip `<think>...</think>`; Jinja2 does this automatically, custom pipelines must strip manually).

## 4. Starter Skeleton, Benchmark Formats & Tool Calling `[Vendor]`

- **Starter skeleton** (pair with mode-matched sampling from §1): `[General]` `[Vendor]`
  ```text
  [system]
  You are a precise assistant. {{domain_rules}}
  [user]
  {{task_prompt}} /think   <!-- soft switch when enable_thinking=True; use /no_think to skip -->
  ```
- **Benchmark formats:** Math: `"Please reason step by step, and put your final answer within \boxed{}."` Multiple-choice: `"Please show your choice in the answer field with only the choice letter, e.g., \"answer\": \"C\"."`
- **Tool calling:** Use `Qwen-Agent` for MCP servers and built-in tools (`thought_in_content: True` when reasoning is inline). Few-shot guidance and grammar-constrained JSON are `unverified`.
