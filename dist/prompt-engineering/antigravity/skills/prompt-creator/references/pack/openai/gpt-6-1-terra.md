---
name: OpenAI GPT-6.1 Terra prompting reference
covers: gpt-6.1-terra workload profile, visual reasoning, document parsing, technical drawings, and reasoning.effort support/defaults
---

# OpenAI GPT-6.1 Terra (`gpt-6.1-terra`)

Load alongside `openai/core.md` (from `SKILL.md`) for shared GPT-6 context limits, `developer`-first prompt caching, static `previous_response_id` prefixes, and `text.format` structured outputs.

## 1. Model Profile & Effort Defaults `[Vendor]`

| Property | Value |
| :--- | :--- |
| **Model ID** | `gpt-6.1-terra` |
| **Tier & Workload Profile** | Balanced production, visual reasoning, document parsing, technical drawings, natural writing |
| **Context / Output** | `1,050,000` (`1.05M`) context (~`922,000` input max); `128,000` max output |
| **`reasoning.effort` Support** | `none`, `low`, `medium`, `high`, `xhigh`, `max` |
| **Default `reasoning.effort`** | `medium` |
| **`text.verbosity`** | `low`, `medium` (default), `high` |
| **Sampling Overrides** | Unsupported when reasoning is active (`none` allows `temperature`/`top_p`) |

## 2. Terra-Specific Guidance `[Vendor]` `[General]`

- **When to choose Terra:** Use for balanced production workloads, visual/document parsing, technical drawings, computer use, and natural-sounding prose.
- **Effort selection:** Use `"none"` or `"low"` for fast visual/document extraction and `"high"`–`"max"` for dense technical drawings or multi-step screen tasks.
- **Control prose length via `text.verbosity`:** Adjust `text.verbosity` (`low`, `medium`, `high`) rather than modifying `reasoning.effort` to control answer length.
