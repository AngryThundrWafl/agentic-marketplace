---
name: Google Gemini 4 Argon prompting reference
covers: gemini-4-argon role, speed profile, thinking_level validation (400 rules), and implicit-only caching
---

# Google Gemini 4 Argon (`gemini-4-argon`)

Load alongside `gemini/core.md` (from `SKILL.md`) for shared Gemini 4 context limits, `thought_signature` continuity, ignored sampling parameters, and prompt structure.

## 1. Model Profile & Thinking Defaults `[Vendor]`

| Property | Value |
| :--- | :--- |
| **Model ID** | `gemini-4-argon` |
| **Role & Speed Profile** | Initial Gemini 4 frontier release; lower token spend per turn than Carbon |
| **Context / Output** | `1,048,576` unified context; `65,536` (`64K`) foreground output (up to 1M via long decode) |
| **Supported `thinking_level`** | `low`, `medium`, `high` (`MINIMAL` / `XHIGH` → HTTP `400`) |
| **Default `thinking_level`** | `medium` |
| **Sampling Overrides** | Ignored (`temperature`, `top_p`, `top_k` omitted) |
| **Context Caching** | **Implicit caching only** (`>=4,096` tokens, up to 95% discount); explicit caching **unsupported** |

## 2. Prompting & Anti-Patterns `[Vendor]` `[General]`

- **When to choose Argon:** Use when you want Gemini 4 frontier capabilities with lower per-turn token spend than `gemini-4-carbon`.
- **Strict `thinking_level` validation:** Use `low`, `medium`, or `high`; passing `thinking_budget`, `MINIMAL`, or `XHIGH` triggers an HTTP `400` validation error.
- **Context-first ordering:** Place large files above `<task>` and anchor with `"Based on the context above..."`.
