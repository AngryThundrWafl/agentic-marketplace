---
name: OpenAI GPT-6 Luna prompting reference
covers: gpt-6-luna high-volume structured extraction, classification, transformation, and reasoning.effort support
---

# OpenAI GPT-6 Luna (`gpt-6-luna`)

Load alongside `openai/core.md` (from `SKILL.md`) for shared GPT-6 context limits, `developer`-first prompt caching, and `text.format` structured outputs.

## 1. Model Profile & Effort Defaults `[Vendor]`

| Property | Value |
| :--- | :--- |
| **Model ID** | `gpt-6-luna` |
| **Tier & Workload Profile** | Fastest, lowest-cost tier for high-volume structured extraction, classification, transformation |
| **Context / Output** | `1,050,000` (`1.05M`) context (~`922,000` input max); `128,000` max output |
| **`reasoning.effort` Support** | `none`, `low`, `medium`, `high`, `xhigh`, `max` |
| **Default `reasoning.effort`** | `medium` |
| **`text.verbosity`** | `low`, `medium` (default), `high` |
| **Sampling Overrides** | Unsupported when reasoning is active (`none` allows `temperature`/`top_p`) |

## 2. Luna-Specific Guidance `[Vendor]` `[General]`

- **When to choose Luna:** Use for high-throughput, cost-sensitive classification, extraction, and transformation pipelines.
- **Override the `"medium"` default for throughput:** Explicitly set `reasoning.effort: "none"` or `"low"` on high-volume extraction/classification so defaults do not add `"medium"` reasoning latency and token spend.
- **Pair with `text.format` (`json_schema`):** For extraction/classification, enforce schema adherence via `text.format` CFG rather than few-shot formatting hacks.
