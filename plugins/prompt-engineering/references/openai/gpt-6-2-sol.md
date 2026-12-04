---
name: OpenAI GPT-6.2 Sol prompting reference
covers: gpt-6.2-sol and gpt-6.1-sol workload profile, reasoning.effort support/defaults, literal execution, and agent loop tuning
---

# OpenAI GPT-6.2 Sol (`gpt-6.2-sol` / `gpt-6.1-sol`)

Load alongside `openai/core.md` (from `SKILL.md`) for shared GPT-6 context limits, `developer`-first prompt caching, static `previous_response_id` prefixes, and `text.format` structured outputs.

## 1. Model Profile & Effort Defaults `[Vendor]`

| Property | Value |
| :--- | :--- |
| **Model IDs** | `gpt-6.2-sol` (prior minor: `gpt-6.1-sol`) |
| **Tier & Workload Profile** | Cost-efficient everyday workhorse for coding, agent loops, professional workflows |
| **Context / Output** | `1,050,000` (`1.05M`) context (~`922,000` input max); `128,000` max output |
| **`reasoning.effort` Support** | `low`, `medium`, `high`, `xhigh`, `max` (`none`/`minimal` phased out) |
| **Default `reasoning.effort`** | `medium` |
| **`text.verbosity`** | `low`, `medium` (default), `high` |
| **Sampling Overrides** | Unsupported (`temperature`, `top_p`, `top_k` ignored/stripped/rejected) |

## 2. Sol-Specific Behavior & Anti-Patterns `[Vendor]` `[General]`

- **Literal execution & assumption-making:** `gpt-6.2-sol` keeps execution moving with reasonable assumptions—prune redundant legacy `"be concise"` rules, and instruct explicitly to ask clarifying questions when ambiguity should pause tool execution.
- **Avoid phased-out effort levels (`400`):** `reasoning.effort: "none"` or `"minimal"` returns **HTTP 400** on `gpt-6.2-sol` and `gpt-6.1-sol`; migrate to `"low"` for fast tool loops and `"medium"` for everyday coding/reviews.
- **Decouple verbosity in agent loops:** Pair `reasoning.effort: "medium"` or `"high"` with `text.verbosity: "low"` when concise tool summaries are preferred.
- **Agentic coding (`apply_patch`, `shell`, `mcp`):** Grant explicit autonomy for non-destructive reversible edits, define observable `"Done when"` verification calibrated to patch risk, and declare precedence when `AGENTS.md`/skills coexist with user prompts.
