---
name: Cross-model evals and latency reference
covers: Success criteria, evaluation design, code/human/LLM grading, pairwise A/B & bias mitigation, trace grading, model/effort trade-offs, and token trimming
---

# Evals and Latency

Optimization order `[Claude docs]`: first build a prompt that hits target quality without latency/model constraints, then optimize latency while holding quality above threshold.

## 1. Eval Grading & Latency Gates `[Claude docs]`

Define **SMART** criteria across quality, safety (`< 0.1%` toxicity), error severity, latency, and cost. Mirror real-world distributions plus edge cases (missing/irrelevant data, overly long inputs, off-topic/harmful inputs, ambiguous cases), automate checks, and gate every latency change behind the same eval suite:

| Gate | Tier / Lever | Concrete Rule |
| --- | --- | --- |
| **Deterministic checks** | `code-based` | Prefer first wherever exact match, regex, or schema assertions apply (`output == golden_answer`, `key_phrase in output`). |
| **Nuanced / context checks** | `LLM-based` | Include explicit **auto-fail triggers** in the rubric; force discrete `<result>` tags (e.g., `<result>correct</result>`); enable **grader thinking** (parse only `text` blocks for `<result>`, sizing `max_tokens` for thinking + tag). |
| **Non-automatable judgment** | `human` | Reserve strictly for criteria automation cannot score reliably. |
| **Latency & token trimming** | `claude-haiku-5-5` + `effort: low` | Use `claude-haiku-5-5` with `output_config: {"effort": "low"}` (leave `max_tokens` headroom for thinking, e.g. `1024`). Trim redundant prompt text; request **sentence/paragraph counts** rather than exact word counts (LLMs track tokens, not words); use tight `max_tokens` only when answers sit at the start. |

## 2. Pairwise Judges, Bias Mitigation & Trace Grading `[Vendor]`

- **Pairwise A/B & binary CI rubrics:** Prefer pairwise A/B comparisons over fragile 1–10 absolute scales when ranking prompt or model variants; reserve binary or tight anchored rubrics for CI gates.
- **Judge bias & calibration:** Mitigate **position bias** (swap/randomize A vs. B order) and **verbosity bias** (penalize unrequested padding in the rubric). Calibrate automated LLM judges against a human-labeled golden split before gating releases (OpenAI Evals dashboard retired `2026-11-30`; use portable harnesses like Promptfoo).
- **Agent execution-trace grading:** For tool-using agents, grade the **full execution trace** (tool selection, argument schemas, error recovery, handoffs, step efficiency) rather than final output alone, and convert production trace failures directly into repeatable regression tests.
