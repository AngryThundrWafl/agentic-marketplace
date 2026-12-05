---
name: Claude legacy models prompting reference
covers: Earlier Claude 4.8 / 5 / 5.1 model prompting deltas, legacy rescue snippets, and migration paths (Fable 5.1, Fable 5, Opus 5, Opus 4.8, Sonnet 5)
---

# Claude Legacy Models (Fable 5.1, Fable 5, Opus 5, Opus 4.8, Sonnet 5)

## 1. Legacy Model Migration & Behavioral Deltas `[Claude docs]`

| Model | Thinking & Effort | Key Behavioral Gotchas & Prompt Fixes | Migration Path |
| --- | --- | --- | --- |
| **Fable 5.1 / Mythos 5.1** | Adaptive always on; default `high` (`medium` ≈ Fable 5; `xhigh`/`max` can double-draft in thinking + reply). | Quieter between tool calls (`display: "updates"`, strip `"hold all findings..."`). Rewrites whole files on small edits (add surgical-edit guidance); copies quotes without quote marks (add `<example>` + `<rationale>`); `"Does this compile without errors?"` triggers false positives (ask `"Are there any bugs...?"`). | **Fable 5.2** (re-sweep `effort`; keep history append-only). |
| **Fable 5 / Mythos 5** | Adaptive only, `summarized` only; default `high` (`low`/`medium` > prior `xhigh`). | Rare `"I'll now run X"` endings; token countdowns trigger early-stop anxiety (see rescue snippet below); working shorthand leaks into final recaps; needs `send_to_user` tool for verbatim pass-through. | **Fable 5.2** (note `Opus 4.8` fallback except `reasoning_extraction`). |
| **Opus 5** | Adaptive on by default; default `high`; `disabled` valid at `<=high` (`xhigh`/`max` → `400`). `1M` context default. | Longer replies (`effort` doesn't shrink—prompt for concision). **Self-verifies automatically** (remove legacy verification prompts). With `disabled`, emits tool calls as plain text or leaks `<thinking>` (remove `"do not think"`; use `low` or rescue snippet below). | **Opus 5.5** (`low` replaces `disabled`). |
| **Opus 4.8** | Thinking **off by default** unless `adaptive` passed; start coding at `xhigh`; `budget_tokens` → `400`. `1M` context default. | Favors reasoning over tool calls; literal scope (won't generalize across sections); `"be conservative"` review bars drop bug recall; persistent cream/serif frontend house style (ask for 4 directions or specs). | **Opus 5.5** (note thinking becomes always-on). |
| **Sonnet 5** | Adaptive **on by default**; default `high`; `disabled` allowed. `budget_tokens` & sampling → `400`. | **Tokenizer emits ~30% more tokens** than 4.6 (raise `max_tokens`); `"be conservative"` drops review recall; `disabled` lowers tool calls unless nudged; fixed frontend house style unless 4 directions/specs given. | **Sonnet 5.5** (re-sweep `effort`; `disabled` removed). |

## 2. Verbatim Legacy Rescue Snippets `[Claude docs]`

- **Fable 5.1 — batching implied independent tool calls (turn-scoped system nudge after tool results):**

```text
First privately list what you need next; then request every item that doesn't depend on another's result in this one response.
```

- **Fable 5 — suppressing token-countdown early-stop anxiety:**

```text
You have ample context remaining. Do not stop, summarize, or suggest a new session on account of context limits. Continue the work.
```

- **Opus 5 — when `thinking: "disabled"` is mandatory (prevents plain-text tool calls & tag leakage):**

```text
When you use a tool, you may say a brief sentence first. If no tool can express what the user asked for, say so instead of guessing. Do not include internal or system XML tags in your response.
```
