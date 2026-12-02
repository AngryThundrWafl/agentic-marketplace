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
| **`reasoning.effort` Support** | `low`, `medium`, `high` (`xhigh`/`max`/`none`: `unverified`) |
| **Default `reasoning.effort`** | `medium` |
| **`text.verbosity`** | `low`, `medium` (default), `high` |
| **Sampling Overrides** | Unsupported (`temperature`, `top_p`, `top_k` ignored/stripped/rejected) |

## 2. Terra-Specific Guidance & Gaps `[Vendor]` `[General]`

- **When to choose Terra:** Use for balanced production workloads, visual/document parsing, technical drawings, and natural-sounding prose.
- **Effort ceiling:** Stick to verified `low`, `medium`, and `high` `reasoning.effort` levels (`xhigh`/`max`/`none` are `unverified`).
- **Control prose length via `text.verbosity`:** Adjust `text.verbosity` (`low`, `medium`, `high`) rather than modifying `reasoning.effort` to control answer length.
