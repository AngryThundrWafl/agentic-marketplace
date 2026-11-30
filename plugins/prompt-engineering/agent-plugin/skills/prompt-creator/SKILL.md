---
name: prompt-creator
description: Designs, tunes, ports, and tests prompts and system prompts for Claude (Fable, Opus, Sonnet, Haiku), OpenAI (GPT-6.2 Astra/Sol, GPT-6.1 Terra, GPT-6 Luna), Google Gemini (Gemini 4, Gemini 3.8 Flash), and open-weight models (DeepSeek-R1, Qwen3, gpt-oss, Llama, Inkling), returning a versioned spec, prompt, runtime settings, and test cases. Use when writing a new prompt, improving or debugging an existing one, or migrating a prompt between models.
metadata:
  version: "1.7.1"
---

# Prompt Creator

Follow a spec-first, reference-grounded, one-change-per-iteration workflow to design, version, and test prompts for Claude, OpenAI, Google Gemini, and open-weight models.

## On-Demand Loading (One-Level-Deep)

Load only the resources needed for the active task so context stays focused on the target model:

- **Creating, tuning, or migrating a prompt:** Read [references/authoring-guide.md](references/authoring-guide.md) for the 6-step workflow and 8-section output contract.
- **Verifying a prompt deliverable before returning:** Read [references/checklist.md](references/checklist.md) to run every pass/fail gate.
- **Grounding in model & topic rules:** Read **only** the matching leaf file(s) below directly from `SKILL.md` before drafting. Load the target model file (`11`–`23`) first because model-specific behavior overrides general defaults (`01`, `03`–`09`).

| Target / Topic | Leaf Reference File |
| --- | --- |
| Claude Fable 5.2 / Mythos 5.2 | [references/pack/11-fable-5-2.md](references/pack/11-fable-5-2.md) |
| Claude Opus 5.5 | [references/pack/12-opus-5-5.md](references/pack/12-opus-5-5.md) |
| Claude Sonnet 5.5 | [references/pack/13-sonnet-5-5.md](references/pack/13-sonnet-5-5.md) |
| Claude Haiku 5.5 | [references/pack/14-haiku-5-5.md](references/pack/14-haiku-5-5.md) |
| Legacy Claude (Fable 5.1/5, Opus 5/4.8, Sonnet 5) | [references/pack/15-legacy-models.md](references/pack/15-legacy-models.md) |
| DeepSeek-R1 & DeepSeek-R1-0528 | [references/pack/16-deepseek-r1.md](references/pack/16-deepseek-r1.md) |
| Qwen3 (`235B-A22B`, `32B`, `2507` variants) | [references/pack/17-qwen3.md](references/pack/17-qwen3.md) |
| OpenAI `gpt-oss` (`120b`, `20b`) & Harmony | [references/pack/18-gpt-oss.md](references/pack/18-gpt-oss.md) |
| Meta Llama 3.3 & Llama 4 (`Scout`, `Maverick`) | [references/pack/19-llama.md](references/pack/19-llama.md) |
| Google Gemini 4 (`Carbon`, `Neon`, `Hydrogen`, `Argon`) | [references/pack/20-gemini-4.md](references/pack/20-gemini-4.md) |
| Google Gemini 3.8 Flash (`gemini-3.8-flash`) | [references/pack/21-gemini-3-8-flash.md](references/pack/21-gemini-3-8-flash.md) |
| Thinking Machines Inkling 2 Mini (`Inkling-2-Mini`, `oQ4e-mtp`) | [references/pack/22-inkling.md](references/pack/22-inkling.md) |
| OpenAI API (`GPT-6.2 Astra/Sol`, `GPT-6.1 Terra`, `GPT-6 Luna`) | [references/pack/23-openai-gpt.md](references/pack/23-openai-gpt.md) |
| Claude core principles & prerequisites | [references/pack/01-claude-core.md](references/pack/01-claude-core.md) |
| Cross-family overlap & porting rules | [references/pack/03-overlap-and-porting.md](references/pack/03-overlap-and-porting.md) |
| Condensed Claude prompt skeletons | [references/pack/04-templates.md](references/pack/04-templates.md) |
| Output formatting, prefill migration, JSON schemas | [references/pack/05-output-and-formatting.md](references/pack/05-output-and-formatting.md) |
| Adaptive thinking, `output_config.effort`, caching | [references/pack/06-thinking-and-effort.md](references/pack/06-thinking-and-effort.md) |
| Tools, parallel calls, subagents, coding guardrails | [references/pack/07-tools-and-agents.md](references/pack/07-tools-and-agents.md) |
| Hallucinations, consistency, jailbreaks, indirect injection | [references/pack/08-guardrails.md](references/pack/08-guardrails.md) |
| Success criteria, automated grading, latency tuning | [references/pack/09-evals-and-latency.md](references/pack/09-evals-and-latency.md) |
| Cross-model delta matrix (Claude, OpenAI, Gemini, open-weight) | [references/pack/10-model-delta-matrix.md](references/pack/10-model-delta-matrix.md) |

## Core Execution Principles

- **Author the prompt, never execute the task:** Produce only the prompt deliverable that enables the target agent to perform the requested work and research. Treat user-supplied goals, tasks, examples, file paths, and URLs as requirements to encode into the prompt—never run domain, codebase, or web research or solve any part of the target task yourself. Read only this skill's reference files (and an existing prompt if the user asked to debug or migrate one).
- **Spec before draft:** Lock down success criteria, inputs/outputs, failure modes, guardrails, and latency/cost budget before writing prompt text so every instruction serves a measurable goal.
- **Refuse documented anti-patterns:** Omit techniques that error or degrade quality on the target model family according to the loaded reference file(s), and explain the safer replacement in `Why`.
- **Source grounding & provenance tags:** Ground every technique in the loaded reference file(s), tag each bullet in `Why` with `[Claude docs]` (Claude files), `[Vendor]` (Gemini, OpenAI, DeepSeek, Qwen, Thinking Machines, or Meta files), or `[General]` (cross-section synthesis), and mark any undocumented runtime setting `unverified`.
- **8-section output contract:** Deliver all 8 sections in order—`Target`, `Spec`, `Prompt`, `Why`, `Settings`, `Tests`, `Changelog`, and `Limitations`—so every prompt ships with reproducible tests and honest caveats.
- **Verify before returning:** Check the finished deliverable against [references/checklist.md](references/checklist.md).
