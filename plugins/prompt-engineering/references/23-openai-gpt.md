---
name: OpenAI GPT-6 series prompting reference
covers: OpenAI GPT-6 series models (gpt-6.2-astra, gpt-6.2-sol, gpt-6.1-sol, gpt-6.1-terra, gpt-6-luna), context and output limits, Responses API developer-first caching, static prefix and previous_response_id reasoning persistence, reasoning.effort, text.verbosity, ignored sampling params, literal execution behavior
---

# OpenAI GPT-6 Series (`Astra`, `Sol`, `Terra`, `Luna`)

## 1. Lineup, Context Limits & `reasoning.effort` Defaults `[Vendor]`

All four GPT-6 tiers support a **`1,050,000`-token (`1.05M`) context window** (up to `~922,000` input tokens; some Codex/ChatGPT Work integrations default to `500,000`) and **`128,000` max output tokens**. `[Vendor]`

| Model ID | Tier & Workload Profile | `reasoning.effort` Support | Default Effort |
| :--- | :--- | :--- | :--- |
| **`gpt-6.2-astra`** | Flagship frontier reasoning, heavy coding, cybersecurity, deep research, computer use | `low`, `medium`, `high`, `xhigh`, `max` (`none`/`minimal` unsupported) | `medium` |
| **`gpt-6.2-sol`** / **`gpt-6.1-sol`** | Cost-efficient everyday workhorse for coding, agent loops, professional workflows | `low`, `medium`, `high`, `xhigh`, `max` (`none`/`minimal` phased out) | `medium` |
| **`gpt-6.1-terra`** | Balanced production, visual reasoning, document parsing, technical drawings, natural writing | `low`, `medium`, `high` (`xhigh`/`max`/`none`: `unverified`) | `medium` |
| **`gpt-6-luna`** | Fastest, lowest-cost tier for high-volume structured extraction, classification, transformation | `low`, `medium`, `high` (`none`/`xhigh`/`max`: `unverified`) | `unverified` |

## 2. GPT-6.2 Responses API, Caching & Prefix Continuity `[Vendor]`

- **Place reusable instructions in a leading `developer` message:** On GPT-6.2, top-level `instructions` in the Responses API are appended *after* `input`. Put reusable rules in a `developer` message as the **first item in `input`** to qualify for prompt caching, reserving top-level `instructions` for per-request guidance.
- **Keep conversation prefixes static (`previous_response_id`):** GPT-6.2+ drops downstream reasoning items if mid-conversation prefixes change (prior history, `developer` messages, tool calls, model downgrades, or user/org changes). Keep prefixes append-only.
- **Decouple thinking depth from output length:**
  - **`reasoning.effort`** (`low`, `medium`, `high`, `xhigh`, `max`): `low` (fast tool loops/extraction), `medium` (everyday coding/reviews), `high`/`xhigh` (complex debugging/refactors), `max` (intensive offline research/computer use).
  - **`text.verbosity`** (`low`, `medium` [default], `high`): Controls final prose length independently of `reasoning.effort`.
- **Sampling parameters unsupported:** `temperature`, `top_p`, and `top_k` are ignored, stripped, or rejected on GPT-6 reasoning configurations.

## 3. Prompting Strategy & Starter Skeleton `[Vendor]` `[General]`

- **Concise & literal by default:** GPT-6.2 Astra/Sol keep execution moving with reasonable assumptions—prune redundant legacy `"be concise"` rules, and instruct explicitly to ask clarifying questions if ambiguity should pause execution.
- **Write like a structured brief:** Define **Goals, Context, Constraints, Format, and Checks** with XML tags (`<context>`, `<constraints>`) or Markdown headers. Drop ceremonial persona fluff and manual `"think step by step"` nudges.
- **Zero-shot first & Structured Outputs:** Start zero-shot; add few-shot examples only for rigid output schemas. Use `text.format` (`json_schema` / CFG) for strict schema adherence.

```yaml
# GPT-6.2 Responses API prompt & settings skeleton [Vendor] [General]
model: gpt-6.2-astra
input:
  - role: developer   # first item in input for prompt caching
    content: "You are a precise software engineering assistant. Ask clarifying questions before editing if requirements are ambiguous; cite exact file paths and verify edge cases from context."
  - role: user
    content: "<context>\n{{code_or_docs}}\n</context>\n\n{{concrete_task}}"
reasoning: { effort: "high" }
text: { format: { type: "text" }, verbosity: "low" }
```
