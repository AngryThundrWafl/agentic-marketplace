---
name: skill-creator
description: Creates, refactors, and audits portable Agent Skills (SKILL.md, frontmatter, references, scripts) against the agentskills.io spec and Anthropic authoring best practices. Use when writing a new skill, restructuring an existing one, reviewing a skill or plugin for compliance, or fixing skill triggering.
metadata:
  version: "1.10.1"
---

# Skill Creator

Author, refactor, and audit portable Agent Skills (`skills/<skill-name>/SKILL.md`) conforming to the `agentskills.io` specification, Agent Plugins v1.0.0 packaging rules, and the shared Prompting Reference Pack.

## On-Demand Loading (One-Level-Deep)

Load only the resources needed for the active task so startup and runtime context stay lean:

- **Creating or refactoring a skill:** Read [references/authoring-guide.md](references/authoring-guide.md) for the 6-step authoring procedure.
- **Auditing or verifying a skill:** Read [references/checklist.md](references/checklist.md) for the pass/fail verification rubric.
- **Writing model- or task-specific prompting instructions:** Read **only** the matching leaf file(s) below directly from `SKILL.md`. Load the target model card (plus its family `core.md` when applicable) before `shared/` topic files, since model-specific behavior overrides general defaults.

| Family | Target / Topic | Leaf Reference File |
| --- | --- | --- |
| **Claude** | Claude core principles (clarity, XML, few-shot, long context) | [../prompt-creator/references/pack/claude/core.md](../prompt-creator/references/pack/claude/core.md) |
| **Claude** | Condensed Claude prompt skeletons | [../prompt-creator/references/pack/claude/templates.md](../prompt-creator/references/pack/claude/templates.md) |
| **Claude** | Claude Fable 5.2 / Mythos 5.2 overrides | [../prompt-creator/references/pack/claude/fable-5-2.md](../prompt-creator/references/pack/claude/fable-5-2.md) |
| **Claude** | Claude Opus 5.5 overrides | [../prompt-creator/references/pack/claude/opus-5-5.md](../prompt-creator/references/pack/claude/opus-5-5.md) |
| **Claude** | Claude Sonnet 5.5 overrides | [../prompt-creator/references/pack/claude/sonnet-5-5.md](../prompt-creator/references/pack/claude/sonnet-5-5.md) |
| **Claude** | Claude Haiku 5.5 overrides | [../prompt-creator/references/pack/claude/haiku-5-5.md](../prompt-creator/references/pack/claude/haiku-5-5.md) |
| **Claude** | Legacy Claude (Fable 5.1/5, Opus 5/4.8, Sonnet 5) | [../prompt-creator/references/pack/claude/legacy.md](../prompt-creator/references/pack/claude/legacy.md) |
| **OpenAI** | OpenAI GPT-6 core (Responses API, caching, effort, verbosity) | [../prompt-creator/references/pack/openai/core.md](../prompt-creator/references/pack/openai/core.md) |
| **OpenAI** | OpenAI `gpt-6.2-astra` | [../prompt-creator/references/pack/openai/gpt-6-2-astra.md](../prompt-creator/references/pack/openai/gpt-6-2-astra.md) |
| **OpenAI** | OpenAI `gpt-6.2-sol` / `gpt-6.1-sol` | [../prompt-creator/references/pack/openai/gpt-6-2-sol.md](../prompt-creator/references/pack/openai/gpt-6-2-sol.md) |
| **OpenAI** | OpenAI `gpt-6.1-terra` | [../prompt-creator/references/pack/openai/gpt-6-1-terra.md](../prompt-creator/references/pack/openai/gpt-6-1-terra.md) |
| **OpenAI** | OpenAI `gpt-6-luna` | [../prompt-creator/references/pack/openai/gpt-6-luna.md](../prompt-creator/references/pack/openai/gpt-6-luna.md) |
| **Gemini** | Google Gemini 4 core (1M context, `thinking_level`, `thought_signature`) | [../prompt-creator/references/pack/gemini/core.md](../prompt-creator/references/pack/gemini/core.md) |
| **Gemini** | Google Gemini 4 Carbon (`gemini-4-carbon`) | [../prompt-creator/references/pack/gemini/gemini-4-carbon.md](../prompt-creator/references/pack/gemini/gemini-4-carbon.md) |
| **Gemini** | Google Gemini 4 Neon (`gemini-4-neon`) | [../prompt-creator/references/pack/gemini/gemini-4-neon.md](../prompt-creator/references/pack/gemini/gemini-4-neon.md) |
| **Gemini** | Google Gemini 4 Hydrogen (`gemini-4-hydrogen`) | [../prompt-creator/references/pack/gemini/gemini-4-hydrogen.md](../prompt-creator/references/pack/gemini/gemini-4-hydrogen.md) |
| **Gemini** | Google Gemini 4 Argon (`gemini-4-argon`) | [../prompt-creator/references/pack/gemini/gemini-4-argon.md](../prompt-creator/references/pack/gemini/gemini-4-argon.md) |
| **Gemini** | Google Gemini 3.8 Flash (`gemini-3.8-flash`) | [../prompt-creator/references/pack/gemini/gemini-3-8-flash.md](../prompt-creator/references/pack/gemini/gemini-3-8-flash.md) |
| **Open-Weight** | DeepSeek-R1 & DeepSeek-R1-0528 | [../prompt-creator/references/pack/open-weight/deepseek-r1.md](../prompt-creator/references/pack/open-weight/deepseek-r1.md) |
| **Open-Weight** | Qwen3 & Qwen3.5 (`235B-A22B`, `32B`, `2507`, `3.5`) | [../prompt-creator/references/pack/open-weight/qwen3.md](../prompt-creator/references/pack/open-weight/qwen3.md) |
| **Open-Weight** | OpenAI `gpt-oss` (`120b`, `20b`) & Harmony | [../prompt-creator/references/pack/open-weight/gpt-oss.md](../prompt-creator/references/pack/open-weight/gpt-oss.md) |
| **Open-Weight** | Meta Llama 3.3 & Llama 4 (`Scout`, `Maverick`) | [../prompt-creator/references/pack/open-weight/llama.md](../prompt-creator/references/pack/open-weight/llama.md) |
| **Open-Weight** | Thinking Machines Inkling 2 Mini (`Inkling-2-Mini`, `oQ4e-mtp`) | [../prompt-creator/references/pack/open-weight/inkling.md](../prompt-creator/references/pack/open-weight/inkling.md) |
| **Shared** | Cross-family overlap & porting rules | [../prompt-creator/references/pack/shared/overlap-and-porting.md](../prompt-creator/references/pack/shared/overlap-and-porting.md) |
| **Shared** | Side-by-side cross-model delta matrix | [../prompt-creator/references/pack/shared/model-delta-matrix.md](../prompt-creator/references/pack/shared/model-delta-matrix.md) |
| **Shared** | Output formatting, prefill migration, JSON structured outputs | [../prompt-creator/references/pack/shared/output-and-formatting.md](../prompt-creator/references/pack/shared/output-and-formatting.md) |
| **Shared** | Adaptive thinking, `output_config.effort`, caching | [../prompt-creator/references/pack/shared/thinking-and-effort.md](../prompt-creator/references/pack/shared/thinking-and-effort.md) |
| **Shared** | Tool steering, parallelism, subagents, coding guardrails | [../prompt-creator/references/pack/shared/tools-and-agents.md](../prompt-creator/references/pack/shared/tools-and-agents.md) |
| **Shared** | Hallucinations, consistency, injection, refusals & safety filters | [../prompt-creator/references/pack/shared/guardrails.md](../prompt-creator/references/pack/shared/guardrails.md) |
| **Shared** | Success criteria, pairwise A/B, trace grading, latency tuning | [../prompt-creator/references/pack/shared/evals-and-latency.md](../prompt-creator/references/pack/shared/evals-and-latency.md) |

## Workflow Summary

1. **Clarify scope & triggers:** Define success criteria, target harnesses/models, and trigger/non-trigger boundaries.
2. **Ground in leaf references:** Load only the matching reference file(s) from the table above before drafting instructions.
3. **Structure progressive disclosure:** Keep `SKILL.md` thin and route directly (one level deep) to self-contained leaf files under `references/`, `scripts/`, or `assets/`.
4. **Author valid frontmatter:** Use only allowed `agentskills.io` keys, match `name` to the parent directory, and write a clean single-line, third-person `description` with triggers.
5. **Write clear, positive guides:** Explain rationale ("why"), use neutral tool triggers, tag model-behavior claims `[Claude docs]`, `[Vendor]`, `[General]`, or `unverified`, and link rather than duplicate model rules.
6. **Validate & iterate:** Verify every gate in [references/checklist.md](references/checklist.md), run repository/CLI validators, and refine one variable per iteration against evals.

## Audit Mode

When asked to audit or review existing skills, report before editing so the user stays in control of changes. When the user pastes a draft `SKILL.md` inline, audit the provided text directly without attempting to open external paths outside the skill directory:

1. Grade every gate in [references/checklist.md](references/checklist.md) per skill using the exact literal labels `PASS`, `FAIL`, or `N/A` (e.g., `- **FAIL** (\`path:line\`) — ...`, `- **PASS** — ...`, `- **N/A** — ...`) rather than paraphrasing them into prose headings.
2. Propose prioritized fixes grouped by file, noting any required version bump.
3. Apply fixes only after the user approves them, then re-run the validators.
