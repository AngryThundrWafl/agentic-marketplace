# Prompt Creator Authoring Guide

Use this leaf procedure to design, tune, migrate, and version prompts using the model and topic reference file(s) already loaded from `SKILL.md`. Ground model-specific rules, sampling presets, and API limits in those loaded files rather than memory.

---

## 1. Six-Step Workflow

### Step 1 — Identify Target, Surface & Reference Precedence
- **Exact model ID / family:** Record the exact model ID from the `SKILL.md` target table.
- **Deployment surface:** `Messages API`, `Responses API`, `GenerateContent / Interactions API`, `Chat`, `Agent/Tools`, `Batch`, or `Self-hosted` (`vLLM`, `SGLang`, `Transformers`, `openai-harmony`).
- **Migration source (if porting):** Explicitly name the source model (or source family/era when no checkpoint is supplied, e.g., `Claude legacy (pre-4.6)`) in `Target` rather than disclaiming that the model is unspecified, so obsolete scaffolding (deprecated API parameters, incompatible chat tokens, aggressive tool-trigger wording, legacy verification nudges) is audited and pruned before adding new instructions.
- **Reference precedence:** Apply the **model-specific file first** whenever it overrides general topic guidance (or its family `core.md`), and ground cross-family ports in `shared/overlap-and-porting.md` / `shared/model-delta-matrix.md`.

### Step 2 — Write the Spec First
Lock down `2. Spec` (see Output Contract below) before drafting prompt text: SMART thresholds, required inputs/untrusted-data boundaries, exact output shape, target-specific failure modes, confirmation/grounding/uncertainty guardrails, and TTFT/token budget.

### Step 3 — Draft the Prompt & Refuse Documented Anti-Patterns
- Write clear, literal instructions that pass the colleague test; use numbered steps when order matters, positive framing aligned to the desired output format, and explain **why** key constraints matter.
- Structure instructions, context, untrusted inputs, and examples using the target family's native roles and delimiters (XML tags and `tool_result` on Claude; `developer`/`user` on OpenAI; `system_instruction` + XML/Markdown on Gemini; native role/token envelopes on open-weight families).
- For long context, place source material above instructions and require verbatim quote or citation grounding before synthesis.
- **Refuse target anti-patterns & prune legacy scaffolding:** Exclude every technique documented as causing API errors, quality collapse, repetition loops, token mixing, or safeguard refusals on the target, replacing each with the documented alternative.

### Step 4 — Specify Runtime Settings From Loaded References
Copy concrete settings (thinking/reasoning control, `effort`, structured-output schema, `max_tokens`, streaming, sampling, context scaling) directly from the loaded target file(s):
- Omit parameters rejected by the target API or model version, and state why in `Settings` or `Why`.
- Mark every parameter absent from the target's reference file **`unverified`** so operators benchmark it instead of inheriting another model's defaults.

| Deployment Surface | Settings & Plumbing Scope |
| --- | --- |
| `Messages API / Responses API / GenerateContent / Batch / Self-hosted` | Specify raw API constraints explicitly: streaming thresholds, `max_tokens` headroom, append-only history, thinking-block retention/stripping, schema grammar limits, and refusal handling. |
| `Chat / Agent/Tools` (harness-managed) | Specify model-level settings (`effort`, `thinking`, schema) only; note in `Limitations` that the harness manages history, streaming, retries, permissions, and timeouts automatically. |

### Step 5 — Design At Least 3 Tests With Grading Methods
Cover (1) **Happy path**, (2) **Edge / adversarial / guardrail** (missing/ambiguous input, long-context grounding, indirect injection, refusal, or confirmation gate), and (3) **Format / schema / regression** (truncation counts as failure). On `Agent/Tools` surfaces, include **execution-trace assertions** (tool selection, argument schemas, error recovery, step efficiency). Assign a grading tier to each:

| Condition Type | Grading Tier | Requirement |
| --- | --- | --- |
| Deterministic checks (schema, regex, exact keys) | `code-based` | Prefer first wherever deterministic assertions apply. |
| Nuanced judgment (tone, reasoning quality, grounding) | `LLM-based` | Include auto-fail rubric, discrete `<result>` tags, and grader thinking enabled; calibrate recurring judges against a human golden split, and prefer order-swapped pairwise A/B comparisons (penalizing verbosity) when ranking variants. |
| Subjective / non-automatable checks | `human` | Reserve for what automation cannot score reliably. |

### Step 6 — Version & Iterate (One Change Per Iteration)
Start baselines at `v0.1.0`, bump semver on each iteration, isolate **one change per iteration** (one prompt edit, setting, or schema change), and record the hypothesis and before/after eval delta (or `not yet run — baseline`) in `Changelog`.

---

## 2. Output Contract (8 Sections, In Order)

Deliver exactly these sections so every prompt is reproducible, auditable, and testable:

```markdown
## 1. Target
- Model: <exact model ID / family>
- Surface: <Messages API | Responses API | GenerateContent | Chat | Agent/Tools | Batch | Self-hosted>
- Migration from: <none | source model or family/era (e.g., Claude legacy)>
- Reference files loaded: <list>

## 2. Spec
- Success criteria: <SMART metrics & thresholds>
- Inputs / outputs: <required inputs, untrusted boundaries, output shape>
- Failure modes & guardrails: <top failure modes + mitigations>
- Latency & cost budget: <TTFT, streaming/batch, effort/token ceiling>

## 3. Prompt
<Complete, copy-pasteable system / developer / user / tool / schema blocks>

## 4. Why
- <Technique> — <mechanism/reason> <exactly one of [Claude docs] | [Vendor] | [General]>

## 5. Settings
<Parameter table / JSON grounded in loaded files; silent parameters marked `unverified`>

## 6. Tests
1. [Happy Path] Input: ... | Pass: ... | Grading: <code-based | LLM-based | human>
2. [Edge / Guardrail] Input: ... | Pass: ... | Grading: <...>
3. [Format / Regression] Input: ... | Pass: ... | Grading: <...>

## 7. Changelog
- `v0.1.0` — Change: Initial baseline | Hypothesis: ... | Eval delta: not yet run — baseline

## 8. Limitations
- Untested `[General]` syntheses: ...
- `unverified` settings: ...
- Model caveats & harness-side responsibilities: ...
```
