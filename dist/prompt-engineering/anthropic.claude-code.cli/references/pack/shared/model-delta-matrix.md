---
name: Model delta matrix across Claude, Google Gemini, OpenAI, and open-weight families
covers: Side-by-side matrix of covered Claude models, Google Gemini (Gemini 4 and 3.8 Flash), OpenAI GPT-6 (`gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6.1-sol`, `gpt-6.1-terra`, `gpt-6-luna`), and open-weight families (DeepSeek-R1/0528, Qwen3/3.5, gpt-oss, Llama 3.3/4, Inkling 2 Mini)
---

# Model Delta Matrix

## 1. Current Claude Models (`5.2` / `5.5`) `[Claude docs]`

| Model | Default Effort / Thinking | Best For | Top Gotchas & Migration Rules |
| --- | --- | --- | --- |
| **Fable 5.2 / Mythos 5.2** | Adaptive always on (`disabled`/`enabled`/`between_tools` → `400`). Default `high`. | Long async work, orchestration, standalone reports. | Prefix-check `400` on edited history; forced `tool_choice` → `400`. `"Don't deliberate"` fails at `medium`+. Ownership line raises consolidation (`~75%`) at `+70–80%` tokens. Refusals: `cyber`, `bio`, `frontier_llm`, `reasoning_extraction`, `general_harms`. |
| **Opus 5.5** | Adaptive always on (`disabled` → `400`). Default **`medium`**. | Speed, review precision, multihour parallel subagents, knowledge work. | Forced `tool_choice` → `400`. Unattended turns may end on text updates; use `display: "updates"` + silent-streak reminder. Generic `"avoid AI look"` swaps defaults—name anti-patterns. Tag pasted text with random IDs. |
| **Sonnet 5.5** | Adaptive always on (default `high`); `between_tools` OK `<=high` (`disabled` → `400`). | Everyday coding/tool balance (`medium`/`high`). | Forced `tool_choice` → `400`; `xhigh`/`max` spawns extra reviewer subagents. Skips `low`/`medium` JSON reasoning unless nudged; `max_tokens` on JSON = fail. Mid-turn text after `tool_result` risks injection false positives. Refusal fallback to Sonnet 5 (`cyber`/`frontier_llm` only). |
| **Haiku 5.5** | Adaptive on by default (default **`medium`**); `disabled` OK `<=high` (`budget_tokens` → `400`). | Speed-critical chat, routing, guardrail classifiers. | **Empty-reply risk at `xhigh`**; `disabled` + `output_config.format` can skip tools. Needs `{{current_date}}` for search grounding. **No server refusal fallback** (handle `stop_reason: "refusal"`). |

## 2. Legacy Claude Models (`4.8`–`5.1`) `[Claude docs]`

For legacy Claude models (`Fable 5.1`, `Fable 5`, `Opus 5`, `Opus 4.8`, `Sonnet 5`), load `claude/legacy.md` directly from `SKILL.md`.

## 3. Google Gemini Models (`Gemini 4` & `3.8 Flash`) `[Vendor]`

| Model | Default `thinking_level` / Controls | Context / Output Cap | Top Gotchas & Best For |
| :--- | :--- | :--- | :--- |
| **`gemini-4-carbon`** | `low`, `medium` (default), `high` | `1,048,576` unified / `32K` sync, `64K` stream (1M via `continuationToken` / `background=true`) | Custom sampling ignored; **implicit caching only** (`>=4,096`); echo `thoughtSignature`. Hardest verification & long-horizon coding. |
| **`gemini-4-neon`** | `low`, `medium`, `high` (default), `xhigh` | `1,048,576` unified / `32K` sync, `64K` stream (1M long decode) | Custom sampling ignored; **implicit caching only** (`>=4,096`); Office/ODF supported. Balanced mid-tier frontier reasoning. |
| **`gemini-4-hydrogen`** | `low`, `medium`, `high` (default), `xhigh` (`MINIMAL`/`thinking_budget` → `400`) | `1,048,576` unified / `32K` sync, `65,536` stream (1M long decode) | Custom sampling ignored; **implicit caching only** (`>=4,096` tokens). Default workhorse for fast coding & agentic loops. |
| **`gemini-4-argon`** | `low`, `medium`, `high` (`MINIMAL`/`XHIGH` → `400`) | `1,048,576` unified / `32K` sync, `64K` stream (1M long decode) | Custom sampling ignored; **implicit caching only** (`>=4,096`); per-item `media_resolution`. Lower token spend per turn than Carbon. |
| **`gemini-3.8-flash`** | `low`, `medium` (default), `high` (`minimal`/`thinking_budget` → error) | `1,048,576` in / `65,536` `max_output_tokens` (shared thinking + output) | Keep `temperature=1.0` (lowering risks loops); implicit + explicit caching (`>=4,096`); preserve `thought_signature` or `previous_interaction_id`. |

## 4. OpenAI GPT-6 Series (`Astra`, `Sol`, `Terra`, `Luna`) `[Vendor]`

| Model | Default `reasoning.effort` / Controls | Context / Output Cap | Top Gotchas & Best For |
| :--- | :--- | :--- | :--- |
| **`gpt-6.2-astra`** | `low`–`max`, default `medium` (`none`/`minimal` → `400`) | `1.05M` (`~922K` in) / `128K` out | `temperature`/`top_p` unsupported; `text.verbosity`; `developer`-first caching + `prompt_cache_options`. Keep prefixes static & preserve `phase`. |
| **`gpt-6.2-sol`** / **`gpt-6.1-sol`** | `low`–`max`, default `medium` (`none`/`minimal` → `400`) | `1.05M` / `128K` out | Responses API (`previous_response_id` / ZDR encrypted replay), `developer`-first caching, `text.format` (`json_schema`/CFG). Cost-efficient workhorse; prune `"be concise"`. |
| **`gpt-6.1-terra`** | `none`–`max`, default `medium` | `1.05M` / `128K` out | `developer` role, `text.verbosity`; `temperature`/`top_p` allowed only at `none`. Visual reasoning, doc parsing, technical drawings, computer use. |
| **`gpt-6-luna`** | `none`–`max`, default `medium` | `1.05M` / `128K` out | Set `"none"`/`"low"` explicitly to avoid `"medium"` latency; `text.format` (`json_schema`/CFG). Fastest, lowest-cost extraction, classification, transformation. |

## 5. Open-Weight Family Summary `[Vendor]`

| Family / Variant | Thinking / Reasoning Control | Recommended Sampling | Top Structural / Prompt Rule |
| --- | --- | --- | --- |
| **DeepSeek-R1** (`671B/37B`, `128K`) | `<think>\n` assistant prefill required | `temp=0.6` (`0.5`–`0.7`), `top_p=0.95` | **Zero-shot only, no `system` prompt**; all rules in `user`; `\boxed{}` for math. |
| **DeepSeek-R1-0528** (`128K` / `163,840` pos) | Automatic (no `<think>\n` prefill) | `temp=0.6`, `top_p=0.95` | `system` supported; `[file name]` & `[webpage X begin]` + `[citation:X]`; `<｜tool▁calls▁begin｜>` tool tokens. |
| **Qwen3** (`235B-A22B`, `32B`, `32K`/`131K` YaRN) | `enable_thinking=True\|False`; `/think`, `/no_think` | Think: `0.6/0.95/20/0`; Non-think: `0.7/0.8/20/0` | Strip `<think>` from history; **no greedy decoding** in thinking mode; `<tools>` + `<tool_call>`. |
| **Qwen3-2507** (`Instruct` / `Thinking`, `262K`/`1M` DCA) | Single-mode weights (`Thinking` injects `<think>`) | Same mode-matched presets as Qwen3 | Parse `</think>` (`151668`) on `Thinking-2507`; strip history `<think>`. |
| **Qwen3.5** (`397B-A17B`, `27B`, `9B`, `262K`) | `chat_template_kwargs.enable_thinking` (`<=9B` off default) | Think: `1.0/0.95/20/0` + `presence_penalty=1.5` (**coding: `0.6`/`0.0`**) | Non-zero `presence_penalty` causes syntax drift in coding; strip history `<think>`. |
| **OpenAI `gpt-oss`** (`120b`, `20b`, `128K`) | `Reasoning: low \| medium \| high` in `system` | `temp=1.0`, `top_p=1.0` | **Harmony format mandatory**; custom rules in `developer`; hide `analysis`; raise local ctx from short defaults. |
| **Meta Llama 3.3** (`70B`, `128K`) & **Llama 4** (`Scout` `10M`, `Maverick` `1M`) | None (`unverified`) | `3.3` & `Scout`: `temp=0.6`, `top_p=0.9` (`Maverick`: `unverified`) | Distinct headers/stops (`<\|eot_id\|>` vs `<\|eot\|>`); Pythonic `[func(k=v)]` tools (no `<\|python_tag\|>` on 4); external Llama Guard. |
| **Inkling 2 Mini** (`1M`) | `reasoning_effort` (`0.0`–`0.99` / `"none"`..`"max"`, default `0.9`) | `do_sample: true`, `temp=1.0` | `<\|message_*\|>` + `<\|content_*\|>` blocks; vLLM `--reasoning-parser inkling --tool-call-parser inkling`; cap turns & sandbox. |
