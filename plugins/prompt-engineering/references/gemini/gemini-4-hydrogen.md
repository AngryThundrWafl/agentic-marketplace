---
name: Google Gemini 4 Hydrogen prompting reference
covers: gemini-4-hydrogen role, speed profile, thinking_level validation (400 rules), implicit-only caching, and agentic tool loops
---

# Google Gemini 4 Hydrogen (`gemini-4-hydrogen`)

Load alongside `gemini/core.md` (from `SKILL.md`) for shared Gemini 4 context limits, `thought_signature` continuity, ignored sampling parameters, and prompt structure.

## 1. Model Profile & Thinking Defaults `[Vendor]`

| Property | Value |
| :--- | :--- |
| **Model ID** | `gemini-4-hydrogen` |
| **Role & Speed Profile** | High-speed, efficient everyday coding and agentic tool loops (`fast`) |
| **Context / Output** | `1,048,576` unified context; `65,536` (`64K`) foreground output (up to 1M via long decode) |
| **Supported `thinking_level`** | `low`, `medium`, `high`, `xhigh` |
| **Default `thinking_level`** | `high` |
| **Sampling Overrides** | Ignored (`temperature`, `top_p`, `top_k` omitted) |
| **Context Caching** | **Implicit caching only** (`>=4,096` tokens); explicit caching **unsupported** |

## 2. Hydrogen-Specific API Gates & Anti-Patterns `[Vendor]`

- **Strict `thinking_level` validation:** Passing legacy `thinking_budget` or `thinking_level="MINIMAL"` on `gemini-4-hydrogen` triggers an HTTP `400` validation error. Use `low`, `medium`, `high`, or `xhigh`.
- **No explicit context caching:** Do not configure explicit cache APIs on Hydrogen; rely on automatic implicit caching with static `system_instruction` and leading context prefixes (`>=4,096` tokens).
- **Mandatory `thought_signature` in tool loops:** Use `google-genai` / `@google/genai` history objects or Interactions API (`store: true`), or echo `thoughtSignature` verbatim on raw REST calls (`400` if omitted).
