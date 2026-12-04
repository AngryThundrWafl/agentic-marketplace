---
name: Google Gemini 4 Carbon prompting reference
covers: gemini-4-carbon role, speed profile, thinking_level support/defaults (low/medium/high), and implicit-only caching
---

# Google Gemini 4 Carbon (`gemini-4-carbon`)

Load alongside `gemini/core.md` (from `SKILL.md`) for shared Gemini 4 context limits, `thought_signature` continuity, ignored sampling parameters, and prompt structure.

## 1. Model Profile & Thinking Defaults `[Vendor]`

| Property | Value |
| :--- | :--- |
| **Model ID** | `gemini-4-carbon` |
| **Role & Speed Profile** | Flagship heavy reasoning, scientific/security verification, long-horizon coding (`deliberate`) |
| **Context / Output** | `1,048,576` unified context; `65,536` (`64K`) foreground output (up to 1M via long decode) |
| **Supported `thinking_level`** | `low`, `medium`, `high` (`MINIMAL` / `XHIGH` unsupported) |
| **Default `thinking_level`** | `medium` |
| **Sampling Overrides** | Ignored (`temperature`, `top_p`, `top_k` omitted) |
| **Context Caching** | **Implicit caching only** (`>=4,096` tokens, up to 95% discount); explicit caching **unsupported** |

## 2. Prompting & Anti-Patterns `[Vendor]` `[General]`

- **When to choose Carbon:** Use for deliberate, multi-step verification, security audits, or complex architecture tasks where reasoning depth outweighs turn speed.
- **Valid `thinking_level` values:** Use `low`, `medium`, or `high` rather than `thinking_budget` or `xhigh`/`minimal`.
- **Context-first ordering:** Place large repositories or documents before `<task>` and anchor with `"Based on the context above..."`.
