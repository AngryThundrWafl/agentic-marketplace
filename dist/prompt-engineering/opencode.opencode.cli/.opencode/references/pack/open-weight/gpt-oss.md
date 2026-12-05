---
name: OpenAI gpt-oss and Harmony format prompting reference
covers: OpenAI gpt-oss-120b, gpt-oss-20b, mandatory o200k_harmony format, role hierarchy, Reasoning levels, analysis/commentary/final channels, built-in and custom function declarations
---

# OpenAI `gpt-oss` (`120b`, `20b`) & Harmony Format

## 1. Model & Sampling Summary `[Vendor]`

| Model | Active / Total Params | Sampling (`Temp`, `TopP`, `TopK`, `MinP`, `Presence Penalty`) | Max Context / Output | Reasoning Control |
| :--- | :--- | :--- | :--- | :--- |
| **`gpt-oss-120b`** | 117B total / 5.1B active MoE (MXFP4) | `Temp=1.0`, `TopP=1.0` (`TopK`/`MinP`/`Presence Penalty`: `unverified`) | `131,072` (`128K` via YaRN; raise local runner defaults explicitly) | `Reasoning: low \| medium \| high` in `system` (default `medium`) |
| **`gpt-oss-20b`** | 21B total / 3.6B active MoE (MXFP4) | `Temp=1.0`, `TopP=1.0` (`TopK`/`MinP`/`Presence Penalty`: `unverified`) | `131,072` (`128K` via YaRN; raise local runner defaults explicitly) | `Reasoning: low \| medium \| high` in `system` (default `medium`) |

## 2. Mandatory Harmony Format (`o200k_harmony`) `[Vendor]`

- **Hard requirement:** Both models fail outside `o200k_harmony`. Use `openai-harmony` or compliant framework chat templates (`<|start|>{header}<|message|>{content}<|end|>`).

## 3. Role Hierarchy, Reasoning Levels & Channels `[Vendor]`

- **Instruction hierarchy:** `system` > `developer` > `user` > `assistant` > `tool`.
- **`system` message (meta, reasoning effort & built-in tools):**
  - Keep identity verbatim (`You are ChatGPT, a large language model trained by OpenAI.`), `Knowledge cutoff: 2024-06`, and `Current date: YYYY-MM-DD`.
  - Set `Reasoning: low | medium | high` (default `medium`).
  - Include `# Valid channels: analysis, commentary, final. Channel must be included for every message.`, `Calls to these tools must go to the commentary channel: 'functions'.` (when functions exist), and built-in `# Tools` (`browser`, `python`).
- **`developer` message (custom instructions, functions & schemas):**
  - Acts as the customizable system prompt (`# Instructions`).
  - Declares custom functions (`# Tools` → `## functions` → TypeScript `namespace functions { type fn = (_: { ... }) => any; }`).
  - `# Response Formats` (`## {format_name}` + JSON Schema) is **advisory only**—pair with grammar-constrained sampling for strict JSON.
- **Three channels:**
  - `analysis`: CoT plus built-in `browser` (`browser.search`, `browser.open`, `browser.find`; citations `【{cursor}†L{line_start}(-L{line_end})?】` with `<=10` quoted words) and `python` (`/mnt/data`, internal reasoning only). **Never expose `analysis` to end users** (lacks `final`-channel safety standards).
  - `commentary`: Custom function calls (`<|channel|>commentary to=functions.<name> <|constrain|>json<|message|>{...}<|call|>`) and optional action-plan preambles; tool outputs return as `<|start|>functions.<name> to=assistant<|channel|>commentary<|message|>{output}<|end|>`.
  - `final`: End-user response terminated at decode time by `<|return|>`.

## 4. Harmony Starter Skeleton `[Vendor]` `[General]`

Render via `openai-harmony` or a compliant chat template (self-hosted/custom runners must normalize `<|return|>` → `<|end|>` and retain `analysis` across intermediate tool turns while dropping it after `final`):

```text
[system]
You are ChatGPT, a large language model trained by OpenAI.
Knowledge cutoff: 2024-06
Current date: {{YYYY-MM-DD}}
Reasoning: medium
# Valid channels: analysis, commentary, final. Channel must be included for every message.
Calls to these tools must go to the commentary channel: 'functions'.

[developer]
# Instructions
{{custom_system_instructions}}
# Tools
## functions
namespace functions {
type {{tool_name}} = (_: { arg: string }) => any;
} // namespace functions
# Response Formats
// Advisory only — pair with grammar-constrained sampling to guarantee JSON.
{"type":"object","properties":{"answer":{"type":"string"}},"required":["answer"],"additionalProperties":false}

[user]
{{user_query}}
```
