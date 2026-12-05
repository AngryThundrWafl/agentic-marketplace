---
name: prompt-creator
description: Designs, tunes, ports, and tests prompts and system prompts for Claude (Fable, Opus, Sonnet, Haiku), OpenAI (GPT-6.2 Astra/Sol, GPT-6.1 Terra, GPT-6 Luna), Google Gemini (Gemini 4, Gemini 3.8 Flash), and open-weight models (DeepSeek-R1, Qwen3/3.5, gpt-oss, Llama, Inkling), returning a versioned spec, prompt, runtime settings, and test cases. Use when writing a new prompt, improving or debugging an existing one, or migrating a prompt between models.
metadata:
  version: "1.9.1"
---

# Prompt Creator

Follow a spec-first, reference-grounded, one-change-per-iteration workflow to design, version, and test prompts for Claude, OpenAI, Google Gemini, and open-weight models.

## On-Demand Loading (One-Level-Deep)

Load only the resources needed for the active task so context stays focused on the target model:

- **Creating, tuning, or migrating a prompt:** Read [references/authoring-guide.md](references/authoring-guide.md) for the 6-step workflow and 8-section output contract.
- **Verifying a prompt deliverable before returning:** Read [references/checklist.md](references/checklist.md) to run every pass/fail gate.
- **Grounding in model & topic rules:** Read **only** the matching leaf file(s) below directly from `SKILL.md` before drafting. Load the target model card (plus its family `core.md` when applicable) before `shared/` topic files, because model-specific behavior overrides general defaults.

| Family | Target / Topic | Leaf Reference File |
| --- | --- | --- |
| **Claude** | Claude core principles & prerequisites | [../../references/pack/claude/core.md](../../references/pack/claude/core.md) |
| **Claude** | Condensed Claude prompt skeletons | [../../references/pack/claude/templates.md](../../references/pack/claude/templates.md) |
| **Claude** | Claude Fable 5.2 / Mythos 5.2 | [../../references/pack/claude/fable-5-2.md](../../references/pack/claude/fable-5-2.md) |
| **Claude** | Claude Opus 5.5 | [../../references/pack/claude/opus-5-5.md](../../references/pack/claude/opus-5-5.md) |
| **Claude** | Claude Sonnet 5.5 | [../../references/pack/claude/sonnet-5-5.md](../../references/pack/claude/sonnet-5-5.md) |
| **Claude** | Claude Haiku 5.5 | [../../references/pack/claude/haiku-5-5.md](../../references/pack/claude/haiku-5-5.md) |
| **Claude** | Legacy Claude (Fable 5.1/5, Opus 5/4.8, Sonnet 5) | [../../references/pack/claude/legacy.md](../../references/pack/claude/legacy.md) |
| **OpenAI** | OpenAI GPT-6 core (Responses API, caching, effort, verbosity) | [../../references/pack/openai/core.md](../../references/pack/openai/core.md) |
| **OpenAI** | OpenAI `gpt-6.2-astra` | [../../references/pack/openai/gpt-6-2-astra.md](../../references/pack/openai/gpt-6-2-astra.md) |
| **OpenAI** | OpenAI `gpt-6.2-sol` / `gpt-6.1-sol` | [../../references/pack/openai/gpt-6-2-sol.md](../../references/pack/openai/gpt-6-2-sol.md) |
| **OpenAI** | OpenAI `gpt-6.1-terra` | [../../references/pack/openai/gpt-6-1-terra.md](../../references/pack/openai/gpt-6-1-terra.md) |
| **OpenAI** | OpenAI `gpt-6-luna` | [../../references/pack/openai/gpt-6-luna.md](../../references/pack/openai/gpt-6-luna.md) |
| **Gemini** | Google Gemini 4 core (1M context, `thinking_level`, `thought_signature`) | [../../references/pack/gemini/core.md](../../references/pack/gemini/core.md) |
| **Gemini** | Google Gemini 4 Carbon (`gemini-4-carbon`) | [../../references/pack/gemini/gemini-4-carbon.md](../../references/pack/gemini/gemini-4-carbon.md) |
| **Gemini** | Google Gemini 4 Neon (`gemini-4-neon`) | [../../references/pack/gemini/gemini-4-neon.md](../../references/pack/gemini/gemini-4-neon.md) |
| **Gemini** | Google Gemini 4 Hydrogen (`gemini-4-hydrogen`) | [../../references/pack/gemini/gemini-4-hydrogen.md](../../references/pack/gemini/gemini-4-hydrogen.md) |
| **Gemini** | Google Gemini 4 Argon (`gemini-4-argon`) | [../../references/pack/gemini/gemini-4-argon.md](../../references/pack/gemini/gemini-4-argon.md) |
| **Gemini** | Google Gemini 3.8 Flash (`gemini-3.8-flash`) | [../../references/pack/gemini/gemini-3-8-flash.md](../../references/pack/gemini/gemini-3-8-flash.md) |
| **Open-Weight** | DeepSeek-R1 & DeepSeek-R1-0528 | [../../references/pack/open-weight/deepseek-r1.md](../../references/pack/open-weight/deepseek-r1.md) |
| **Open-Weight** | Qwen3 & Qwen3.5 (`235B-A22B`, `32B`, `2507`, `3.5`) | [../../references/pack/open-weight/qwen3.md](../../references/pack/open-weight/qwen3.md) |
| **Open-Weight** | OpenAI `gpt-oss` (`120b`, `20b`) & Harmony | [../../references/pack/open-weight/gpt-oss.md](../../references/pack/open-weight/gpt-oss.md) |
| **Open-Weight** | Meta Llama 3.3 & Llama 4 (`Scout`, `Maverick`) | [../../references/pack/open-weight/llama.md](../../references/pack/open-weight/llama.md) |
| **Open-Weight** | Thinking Machines Inkling 2 Mini (`Inkling-2-Mini`, `oQ4e-mtp`) | [../../references/pack/open-weight/inkling.md](../../references/pack/open-weight/inkling.md) |
| **Shared** | Cross-family overlap & porting rules | [../../references/pack/shared/overlap-and-porting.md](../../references/pack/shared/overlap-and-porting.md) |
| **Shared** | Cross-model delta matrix (Claude, OpenAI, Gemini, open-weight) | [../../references/pack/shared/model-delta-matrix.md](../../references/pack/shared/model-delta-matrix.md) |
| **Shared** | Output formatting, prefill migration, JSON schemas | [../../references/pack/shared/output-and-formatting.md](../../references/pack/shared/output-and-formatting.md) |
| **Shared** | Adaptive thinking, `output_config.effort`, caching | [../../references/pack/shared/thinking-and-effort.md](../../references/pack/shared/thinking-and-effort.md) |
| **Shared** | Tools, parallel calls, subagents, coding guardrails | [../../references/pack/shared/tools-and-agents.md](../../references/pack/shared/tools-and-agents.md) |
| **Shared** | Hallucinations, consistency, injection, refusals & safety filters | [../../references/pack/shared/guardrails.md](../../references/pack/shared/guardrails.md) |
| **Shared** | Success criteria, pairwise A/B, trace grading, latency tuning | [../../references/pack/shared/evals-and-latency.md](../../references/pack/shared/evals-and-latency.md) |

## Core Execution Principles

- **Author the prompt, never execute the task:** Produce only the prompt deliverable that enables the target agent to perform the requested work and research. Treat user-supplied goals, tasks, examples, file paths, and URLs as requirements to encode into the prompt—never run domain, codebase, or web research or solve any part of the target task yourself. Read only this skill's reference files (and an existing prompt if the user asked to debug or migrate one).
- **Spec before draft:** Lock down success criteria, inputs/outputs, failure modes, guardrails, and latency/cost budget before writing prompt text so every instruction serves a measurable goal.
- **Refuse documented anti-patterns:** Omit techniques that error or degrade quality on the target model family according to the loaded reference file(s), and explain the safer replacement in `Why`.
- **Source grounding & provenance tags:** Ground every technique in the loaded reference file(s), tag each bullet in `Why` with `[Claude docs]` (Claude files), `[Vendor]` (Gemini, OpenAI, DeepSeek, Qwen, Thinking Machines, or Meta files), or `[General]` (cross-section synthesis), and mark any undocumented runtime setting `unverified`.
- **8-section output contract:** Deliver all 8 sections in order—`Target`, `Spec`, `Prompt`, `Why`, `Settings`, `Tests`, `Changelog`, and `Limitations`—so every prompt ships with reproducible tests and honest caveats.
- **Verify before returning:** Check the finished deliverable against [references/checklist.md](references/checklist.md).
