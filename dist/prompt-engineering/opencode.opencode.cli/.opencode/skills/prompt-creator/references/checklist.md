# Prompt Deliverable Verification Checklist

Run every check below against your finished prompt deliverable before returning it to the user. Treat each item as a binary **PASS / FAIL** gate and revise any **FAIL** item before finalizing. Verify model-specific rules against the target reference file(s) loaded from `SKILL.md`.

## A. Reference Grounding & Spec-First Gates

- [ ] **Author-only boundary respected:** Deliverable authors a prompt that enables the target agent to perform the requested work and research; the prompt creator did not execute target tasks, pre-solve examples, or run unnecessary domain, codebase, or web research.
- [ ] **Target recorded first:** Exact model ID/family and deployment surface (`API`, `chat`, `agent`, `batch`, or `self-hosted`) are explicitly stated in `Target`.
- [ ] **Migration source recorded (when porting):** Source model (or family/era when only that was supplied) is named in `Target` so obsolete scaffolding is audited and pruned before adding new instructions.
- [ ] **Matching reference files loaded before drafting:** Loaded the target model file first (since model-specific behavior overrides general defaults) plus only the relevant topic reference files.
- [ ] **Spec locked before prompt:** `Spec` defines SMART success criteria, input/output boundaries, failure modes, guardrails, and latency/cost budget prior to drafting `Prompt`.
- [ ] **Grounded techniques only:** Every technique in `Prompt` and `Why` traces directly to the loaded reference file(s), with cross-section syntheses tagged `[General]` in `Why` and `Limitations`.

## B. Output Contract Completeness (All 8 Sections In Order)

- [ ] `1. Target` — Names exact model ID/family, deployment surface, migration source (if applicable), and reference files loaded.
- [ ] `2. Spec` — Covers SMART success criteria, inputs/outputs, failure modes, guardrails, and latency/cost budget.
- [ ] `3. Prompt` — Provides complete, copy-pasteable prompt, tool, template, and/or schema blocks suited to the target surface.
- [ ] `4. Why` — Every bullet carries exactly one provenance tag: `[Claude docs]`, `[Vendor]`, or `[General]`.
- [ ] `5. Settings` — Lists concrete runtime settings grounded in the loaded reference file(s), marking every undocumented parameter `unverified`.
- [ ] `6. Tests` — Includes `>= 3` concrete tests covering (1) happy path, (2) edge/adversarial/guardrail, and (3) format/schema/regression, each with explicit pass/fail criteria and grading tier (`code-based`, `LLM-based`, or `human`).
- [ ] `7. Changelog` — Records semver version, one isolated prompt/setting/schema change per iteration, hypothesis/rationale, and before/after eval delta (or `not yet run — baseline`).
- [ ] `8. Limitations` — Explicitly inventories untested `[General]` syntheses, `unverified` settings, known model caveats, and separates prompt instructions from harness-enforced controls (permissions, approvals, streaming, retries, refusal handling, history management).

## C. Target Anti-Pattern & API Compatibility Gates

Verify zero violations against the loaded model and topic reference file(s):
- [ ] **Wire format & role hierarchy valid:** Prompt uses the target family's required roles, delimiters, and special tokens (no mixed template tokens, omitted mandatory envelopes, or disallowed `system` roles).
- [ ] **API & inference controls valid:** No deprecated or error-producing API parameters for the target model/version (e.g., disallowed prefill, removed thinking/budget modes, forbidden sampling overrides, invalid forced tool-choice settings, or harmful greedy decoding in thinking modes).
- [ ] **Safeguard & visibility hygiene:** Prompt avoids requesting raw internal reasoning in visible output or schema fields where forbidden, keeps private reasoning channels hidden from end users, and isolates untrusted third-party inputs in the target's safe container.
- [ ] **Legacy scaffolding pruned:** Carried-over anti-patterns documented as harmful on the target model (aggressive tool-trigger wording, obsolete verification/narration/caution lines, or incompatible migration snippets) have been removed.

## D. Settings, Schema, Multi-Turn & Eval Discipline

- [ ] **No cross-model extrapolation:** Parameters absent from the target's loaded reference file(s) are explicitly marked `unverified` rather than copied from another model family.
- [ ] **Structured output grammar & safety (when used):** Schema follows all target grammar/complexity limits, omits restricted features and sensitive data from cached schemas, and accounts for advisory-only formats where enforcement is external.
- [ ] **Structured output failure handling (API/Self-hosted surfaces only, when used):** Truncation (`max_tokens` / `LENGTH`) and safeguard refusals fail closed rather than silently accepting partial JSON.
- [ ] **Long-context placement & grounding (when applicable):** Source data sits above queries/instructions with explicit verbatim quote or citation grounding.
- [ ] **Raw-API multi-turn & streaming plumbing (API/Self-hosted surfaces only):** Streaming thresholds, `max_tokens` headroom, and thinking/reasoning history retention or stripping match the target API's exact rules (harness-managed surfaces omit these from prompt text).
- [ ] **Grading tiers & agent trace coverage:** Deterministic checks use `code-based` grading; `Agent/Tools` deliverables assert execution traces (tool choice, arguments, error recovery); nuanced `LLM-based` checks use explicit auto-fail rubrics, discrete `<result>` tags, grader thinking, human-golden calibration for recurring judges, and order-swapped pairwise A/B (with anti-verbosity rubric) when ranking iterations; `human` grading is reserved for non-automatable checks.
