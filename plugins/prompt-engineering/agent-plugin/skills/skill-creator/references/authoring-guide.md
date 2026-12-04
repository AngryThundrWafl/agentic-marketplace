# Skill Authoring Guide

Use this runtime procedure when creating, refactoring, or auditing an Agent Skill under `skills/<skill-name>/`. This document is a self-contained leaf guide; route to model or topic reference files directly from `SKILL.md`.

## Step 1: Clarify Use Case, Target Harnesses/Models, and Triggers

1. **Define success criteria first:** Write SMART targets covering task fidelity, consistency, formatting, safety, and latency/cost before drafting instructions.
2. **Identify target harnesses and packaging:** Package as a standalone skill or portable plugin component at `skills/<skill-name>/SKILL.md` (see Step 3 for `name` and `compatibility` rules).
3. **Identify target models:** Determine whether the skill targets specific Claude, OpenAI, Google Gemini, or open-weight models, or is model-agnostic.
4. **Define trigger boundaries:** List concrete user phrases and task contexts that should activate the skill, plus near-neighbor requests that should stay outside its scope.

## Step 2: Plan Progressive-Disclosure Resources

Keep all references **one level deep** from `SKILL.md` using relative paths from the skill root (`agentskills.io`). Design every companion file as a self-contained **leaf node** with zero multi-hop chains (`SKILL.md` → Guide → Index → Doc A) and zero unshipped local scratch paths:

| Resource / Tier | Purpose | Budget & Rule |
| --- | --- | --- |
| `SKILL.md` frontmatter (Tier 1) | Discovery metadata (`name`, `description`) | ~100 tokens; omit internal filesystem paths from `description`. |
| `SKILL.md` body (Tier 2) | Activation router | `< 500` lines / `< 5,000` tokens (`< 120` lines when paired with `references/` guides). |
| `references/`, `scripts/`, `assets/` (Tier 3) | On-demand leaf procedures, scripts, schemas/templates | Load conditionally by task (state explicit load triggers); smaller, single-topic files save context; open files `> 100` lines with a short TOC. |

## Step 3: Write Valid `SKILL.md` Frontmatter (`agentskills.io`)

Start `SKILL.md` (exact uppercase filename) on line 1 with `---`, a YAML mapping, and closing `---`. Use only the six allowed keys (`agentskills.io` / `skills-ref` reject unknown keys):

| Field | Required | Rules |
| --- | --- | --- |
| `name` | Yes | 1–64 chars; lowercase alphanumeric and single `-` only (upstream `agentskills.io` allows Unicode lowercase, but this repository's host validator requires ASCII `a-z`, `0-9`, `-`—non-ASCII triggers `SKILL_NAME_INVALID`); no leading/trailing `-`; no `--`; exact match to parent directory name |
| `description` | Yes | 1–1024 non-empty chars; single line; omit `: ` (colon-space) and `<`/`>`; omit internal file paths; write in third person (`"Extracts text from PDFs..."`, not `"I can..."` or `"You can..."`) because it is injected into the system prompt; state **what** the skill does, **when** to use it, and concrete trigger keywords |
| `license` | No | Short license name or bundled license filename |
| `compatibility` | No | 1–500 chars if present; state intended product, system packages, and network needs only when genuinely required |
| `metadata` | No | Mapping of string keys to **string** values (quote versions, e.g., `"1.1.0"`) |
| `allowed-tools` | No | Space-separated string of pre-approved tools (experimental; cross-harness support `unverified` beyond `agentskills.io`) |

## Step 4: Write the Skill Body, Scripts, and Leaf Guides

| Rule | Action |
| --- | --- |
| Clarity, novelty & order | Omit standard background the agent already knows; spend tokens on domain procedures and gotchas, pass the "colleague test", and use numbered steps where order matters. |
| Positive framing & why | State what to do rather than bare prohibitions, match prompt format to output format, and explain **why** constraints matter. |
| XML & examples | Wrap distinct sections/inputs in descriptive XML tags where needed; include 3–5 diverse `<example>` blocks for strict formats. |
| Neutral tool triggers | State whether to act or propose first; use calm triggers (`"Use [tool] when..."`) instead of `"CRITICAL: You MUST..."`; require reading files before editing/answering. |
| Freedom vs. fragility | Use prose for judgment-heavy tasks, templates for patterned tasks, and exact commands/scripts for fragile operations. |
| Bundled `scripts/` (`agentskills.io`) | Prefer isolated runners (`uvx`, `pipx`, `npx`, `bunx`, `go run`) for standard CLIs; use PEP 723 (`# /// script` + `uv run`) for standalone Python helpers. Require non-interactive flags/env/`stdin` (no TTY prompts), `--help`, structured `stdout` (`JSON`/`CSV`/`TSV`) vs `stderr` diagnostics, distinct exit codes, idempotency, and `--dry-run`. |
| Single source & provenance | Link shared model docs from `SKILL.md` rather than duplicating tables; if making model-behavior claims, tag `[Claude docs]`, `[Vendor]`, `[General]`, or `unverified` (leave procedural steps untagged). |

## Step 5: Validate

1. Run every check in `references/checklist.md` (loaded from `SKILL.md`) against the target skill directory.
2. Run `skills-ref validate ./skills/<skill-name>` (if installed) and any host repository/plugin validator.
3. When modifying a shipped plugin skill, bump `version` consistently across `SKILL.md` `metadata.version` and host plugin/catalog manifests so harnesses refresh cached packages.

## Step 6: Iterate with Evals

1. **Behavioral & trigger evals (`evals/evals.json`):** Package `evals/evals.json` (`skill_name`, `evals[]` with `id`, `prompt`, `expectations[]`, `files[]`), grading falsifiable expectations across both **transcript** and **output files** against a without-skill baseline. Split `should_trigger` (`true`/`false` + casual/near-miss) queries into **train (~60%)** and **validation (~40%)** sets to prevent description overfitting.
2. **Grade & iterate:** Prefer deterministic `code-based` checks first, then rubric-driven LLM grading (`<result>` tags, grader thinking enabled). Change **one variable per iteration**, and optimize latency/tokens last while gating on the same eval suite.
