---
name: Meta Llama 3.3 and Llama 4 prompting reference
covers: Meta Llama 3.3 70B Instruct, Llama 4 Scout, Llama 4 Maverick, special tokens and template differences, multimodal image limits, system prompt steerability, zero-shot and built-in tool calling, external guardrails
---

# Meta Llama 3.3 (`70B-Instruct`) & Llama 4 (`Scout`, `Maverick`)

## 1. Model, Modality & Context Summary `[Vendor]`

| Model | Modalities & Languages | Native Context | Sampling & Max Output | Thinking Control |
| :--- | :--- | :--- | :--- | :--- |
| **Llama 3.3** (`meta-llama/Llama-3.3-70B-Instruct`) | Text-only; cutoff Dec 2023; 8 languages (`en`, `de`, `fr`, `it`, `pt`, `hi`, `es`, `th`) | `128K` | `do_sample: true`, `temp: 0.6`, `top_p: 0.9` (max out `unverified`) | None (`unverified`) |
| **Llama 4 Scout** (`meta-llama/Llama-4-Scout-17B-16E-Instruct`, `17B` active / ~`109B` total) | Text + up to `5` tested input images; cutoff Aug 2024; 12 supported languages (adds `ar`, `id`, `tl`, `vi`) | `10M` | `do_sample: true`, `temp: 0.6`, `top_p: 0.9` (max out `unverified`) | None (`unverified`) |
| **Llama 4 Maverick** (`meta-llama/Llama-4-Maverick-17B-128E-Instruct`, `17B` active / ~`400B` total) | Text + up to `5` tested input images; cutoff Aug 2024; 12 supported languages (adds `ar`, `id`, `tl`, `vi`) | `1M` | `unverified` | None (`unverified`) |

## 2. Special Tokens & Template Differences (Llama 3.3 vs. Llama 4) `[Vendor]`

| Template Element | Llama 3.3 (`70B-Instruct`) | Llama 4 (`Scout` / `Maverick`) |
| :--- | :--- | :--- |
| BOS / Base EOS / Pad | `<\|begin_of_text\|>`, `<\|end_of_text\|>` (base only), `<\|finetune_right_pad_id\|>` | `<\|begin_of_text\|>`, `<\|end_of_text\|>` (base only) |
| Header wrapper | `<\|start_header_id\|>{role}<\|end_header_id\|>\n\n` | `<\|header_start\|>{role}<\|header_end\|>\n\n` |
| Turn / tool stop | `<\|eot_id\|>` (turn end), `<\|eom_id\|>` (built-in/JSON continuation) | `<\|eot\|>` (turn end; `<\|eom\|>` in multi-image example) |
| Roles | `system`, `user`, `assistant`, `tool` (`ipython` for built-in output) | `system`, `user`, `assistant` |
| Built-in tool tag | `<\|python_tag\|>` (`Environment: ipython`, `brave_search`, `wolfram_alpha`) | Dropped (`<\|python_tag\|>` / `<\|eom_id\|>` / `tool` / `ipython` removed; use external Pythonic parser) |
| Multimodal tokens | None (text-only) | `<\|image_start\|><\|image\|><\|patch\|>...<\|image_end\|>` with `<\|tile_x_separator\|>` / `<\|tile_y_separator\|>` (`<\|image\|>` separates full-res tiles from overview; max `5` images) |

*(Keep Llama 3.3 and Llama 4 header/stop tokens strictly separate—Llama 4's upstream doc contains a stray `<|eot_id|>` typo in one custom-tool example before `<|eot|>`.)* `[Vendor]`

## 3. Steerability & Tool Calling `[Vendor]`

- **System prompt steerability (Llama 4):** Strong `system` prompts suppress false refusals and preachy phrasing (ban `"it's important to"`, `"it's crucial to"`, `"it's essential to"`, `"it's unethical to"`, `"it's worth noting..."`, `"Remember..."`). Both Llama 3.3 and Llama 4 expect external guardrails (`Llama Guard`, `Prompt Guard`, `Code Shield`). `[Vendor]`
- **Zero-shot tool calling (recommended on 3.3 & 4):** Supply JSON schemas in `system` or `user`; model outputs parallel Pythonic calls `[func1(k=v), func2(...)]` ending with `<|eot_id|>` (3.3) or `<|eot|>` (4). On Llama 4, instruct: emit calls without mixing prose, call only listed functions, avoid returning `[]`, and summarize tool outputs concisely. Custom `<function=name>{json}</function>` tags also work. `[Vendor]`
- **Built-in & JSON single-tool calling (Llama 3.3):** `Environment: ipython` enables code interpreter (`Tools: brave_search, wolfram_alpha` adds search/math), emitting `<|python_tag|>...<|eom_id|>` and returning outputs under `<|start_header_id|>ipython<|end_header_id|>`. `[Vendor]`

## 4. Llama 4 Zero-Shot Tool-Use Starter Skeleton `[Vendor]` `[General]`

```text
[system]
You are a helpful assistant with tool access. Avoid preachy phrasing ("it's important to", "it's crucial to", "Remember...").
Available tools (JSON schemas): {{tool_schemas_json}}
Rules: Output parallel Pythonic calls as [func1(k=v), func2(...)] only—never mix prose with calls, never invent functions, never emit [], and summarize tool results concisely.

[user]
{{user_request}}
```
