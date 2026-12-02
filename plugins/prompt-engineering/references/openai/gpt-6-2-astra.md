---
name: OpenAI GPT-6.2 Astra prompting reference
covers: gpt-6.2-astra workload profile, reasoning.effort support/defaults, literal execution, and Responses API caching
---

# OpenAI GPT-6.2 Astra (`gpt-6.2-astra`)

Load alongside `openai/core.md` (from `SKILL.md`) for shared GPT-6 context limits, `developer`-first prompt caching, static `previous_response_id` prefixes, and `text.format` structured outputs.

## 1. Model Profile & Effort Defaults `[Vendor]`

| Property | Value |
| :--- | :--- |
| **Model ID** | `gpt-6.2-astra` |
| **Tier & Workload Profile** | Flagship frontier reasoning, heavy coding, cybersecurity, deep research, computer use |
| **Context / Output** | `1,050,000` (`1.05M`) context (~`922,000` input max); `128,000` max output |
| **`reasoning.effort` Support** | `low`, `medium`, `high`, `xhigh`, `max` (`none`/`minimal` unsupported) |
| **Default `reasoning.effort`** | `medium` |
| **`text.verbosity`** | `low`, `medium` (default), `high` |
| **Sampling Overrides** | Unsupported (`temperature`, `top_p`, `top_k` ignored/stripped/rejected) |

## 2. Astra-Specific Behavior & Anti-Patterns `[Vendor]` `[General]`

- **Literal execution & assumption-making:** `gpt-6.2-astra` keeps execution moving with reasonable assumptions—prune redundant legacy `"be concise"` rules, and instruct explicitly to ask clarifying questions if ambiguity should pause execution.
- **Avoid unsupported effort levels:** Do not pass `reasoning.effort: "none"` or `"minimal"` (unsupported on `gpt-6.2-astra`); use `"low"` for fast turns.
- **Preserve static prefixes:** Place reusable system rules in the first `developer` item in `input` and keep `previous_response_id` history append-only so reasoning items are not dropped.
