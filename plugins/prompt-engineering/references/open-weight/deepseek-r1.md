---
name: DeepSeek-R1 and DeepSeek-R1-0528 prompting reference
covers: DeepSeek-R1, DeepSeek-R1-Zero, distilled dense checkpoints, DeepSeek-R1-0528, sampling, system prompt rules, thinking prefill, file/web-search templates
---

# DeepSeek-R1 & DeepSeek-R1-0528

## 1. Sampling & Context Summary `[Vendor]`

| Variant | Temp | TopP | Native Context / Max Output | Thinking Control & Tokenizer |
| :--- | :--- | :--- | :--- | :--- |
| **DeepSeek-R1** | `0.5`–`0.7` (`0.6` rec.) | `0.95` | `128K` ctx / `32,768` eval max | Prefill `<think>\n` at output start |
| **DeepSeek-R1-Distill-*** (`Qwen-1.5B..32B`, `Llama-8B/70B`) | `0.5`–`0.7` (`0.6` rec.) | `0.95` | Base model ctx | Use DeepSeek-R1 settings/tokenizers (not base Qwen2.5/Llama defaults) |
| **DeepSeek-R1-0528** | `0.6` | `0.95` | `128K` ctx (`163,840` `max_position_embeddings`) / `64K` eval max | Automatic (no `<think>\n` prefill needed) |
| **DeepSeek-R1-0528-Qwen3-8B** | `0.6` | `0.95` | `Qwen3-8B` ctx | Run like `Qwen3-8B` with `DeepSeek-R1-0528` tokenizer config |

*(Avoid greedy decoding `temperature=0` or sampling outside `0.5`–`0.7`—causes endless repetition and incoherent outputs; `TopK`/`MinP`/`Presence Penalty` are `unverified`.)* `[Vendor]`

## 2. System Prompts & Thinking Controls `[Vendor]`

- **Original DeepSeek-R1:** Omit `system` prompts (put all instructions in `user`), and force every assistant response to begin with `<think>\n` so it does not bypass reasoning with `<think>\n\n</think>`.
- **DeepSeek-R1-0528:** `system` prompts are supported (official identity + date: `该助手为DeepSeek-R1，由深度求索公司创造。\n今天是{current date}。`), and `<think>\n` prefill is no longer required.

## 3. Prompt Templates & Starter Skeletons `[Vendor]`

- **Original DeepSeek-R1 starter skeleton** (`[General]` `[Vendor]`):
  ```text
  [user]
  {{instructions_and_context}}
  Please reason step by step, and put your final answer within \boxed{}.

  [assistant prefill]
  <think>\n
  ```
- **DeepSeek-R1-0528 starter & file upload template** (`[Vendor]`):
  ```text
  [system]
  该助手为DeepSeek-R1，由深度求索公司创造。
  今天是{{current_date}}。

  [user]
  [file name]: {{file_name}}
  [file content begin]
  {{file_content}}
  [file content end]
  {{question}}
  ```
- **Web search template (R1-0528):** `[Vendor]`
  - Wrap retrieved pages as `[webpage X begin]...[webpage X end]`.
  - Require inline `[citation:X]` at sentence ends, multi-source synthesis, and matching user language.
  - Cap at `<=10` list bullets / `<=5` summary points, with no unprovided content.
- **Zero-shot & tool calling:** Use **zero-shot prompts only** on R1 (few-shot examples consistently degrade CoT reasoning). R1-0528 adds native JSON output and function calling via `<｜tool▁calls▁begin｜>` / `<｜tool▁calls▁end｜>` special tokens—preserve exact special tokens in local quantization/runner templates so tool calls do not leak into plain text (multi-turn `<think>` stripping rules in `tokenizer_config.json` remain `unverified`). `[Vendor]`
