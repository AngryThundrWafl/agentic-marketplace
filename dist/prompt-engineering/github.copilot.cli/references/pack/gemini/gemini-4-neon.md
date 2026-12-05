---
name: Google Gemini 4 Neon prompting reference
covers: gemini-4-neon role, speed profile, thinking_level support/defaults, and implicit-only caching
---

# Google Gemini 4 Neon (`gemini-4-neon`)

Load alongside `gemini/core.md` (from `SKILL.md`) for shared Gemini 4 context limits, `thought_signature` continuity, ignored sampling parameters, and prompt structure.

## 1. Model Profile & Thinking Defaults `[Vendor]`

| Property | Value |
| :--- | :--- |
| **Model ID** | `gemini-4-neon` |
| **Role & Speed Profile** | Balanced mid-tier frontier reasoning & high-frequency enterprise workflows (`moderate`) |
| **Context / Output** | `1,048,576` unified context; `65,536` (`64K`) foreground output (up to 1M via long decode) |
| **Supported `thinking_level`** | `low`, `medium`, `high`, `xhigh` |
| **Default `thinking_level`** | `high` |
| **Sampling Overrides** | Ignored (`temperature`, `top_p`, `top_k` omitted) |
| **Context Caching** | **Implicit caching only** (`>=4,096` tokens, up to 95% discount); explicit caching **unsupported** |

## 2. Prompting & Anti-Patterns `[Vendor]` `[General]`

- **When to choose Neon:** Use for balanced enterprise workflows and moderate-latency frontier tasks requiring full `low`–`xhigh` thinking-level control.
- **Tune `thinking_level` instead of sampling:** Adjust `thinking_level` (`low` for lighter turns, `high`/`xhigh` for deeper synthesis) rather than setting `temperature` or `top_p`.
- **Context-first ordering:** Place bulk context above `<task>` and anchor with `"Based on the context above..."`.
