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
| **`reasoning.effort` Support** | `low`, `medium`, `high` (`none`/`xhigh`/`max`: `unverified`) |
| **Default `reasoning.effort`** | `unverified` |
| **`text.verbosity`** | `low`, `medium` (default), `high` |
| **Sampling Overrides** | Unsupported (`temperature`, `top_p`, `top_k` ignored/stripped/rejected) |

## 2. Luna-Specific Guidance & Gaps `[Vendor]` `[General]`

- **When to choose Luna:** Use for high-throughput, cost-sensitive classification, extraction, and transformation pipelines.
- **Set `reasoning.effort` explicitly:** Because the default `reasoning.effort` is `unverified`, specify `"low"` (or `"medium"`/`"high"` as needed) explicitly rather than relying on defaults.
- **Pair with `text.format` (`json_schema`):** For extraction/classification, enforce schema adherence via `text.format` CFG rather than few-shot formatting hacks.
