---
name: Claude tool use and agentic systems reference
covers: Tool-use action steering, parallel tool calling, long-horizon multi-window workflows, state tracking, autonomy & safety, research, subagent orchestration, prompt chaining, scratchpad file cleanup, overeagerness, anti-hardcoding, coding hallucinations, frontend design
---

# Claude Tool Use & Agentic Systems

Scope note: Model-specific tool, subagent, and persistence behavior overrides general defaults when both apply. `[Claude docs]`

## 1. Tool Use Steering & Parallelism [Claude docs]

- **Action vs. suggestion:** Current models follow instructions literally. `"Can you suggest some changes?"` yields suggestions; write `"Change this function..."` or `"Make these edits..."` when you want tool execution.
  - **Proactive default (`<default_to_action>`):** Instruct Claude to implement changes by default rather than only suggesting them, and to infer likely actions and use tools to discover missing details instead of guessing.
  - **Conservative default (`<do_not_act_before_instructions>`):** Instruct Claude to research and recommend when intent is ambiguous, editing or modifying files only when explicitly requested.
- **Avoid overtriggering (Opus 4.5 / 4.6):** Replace aggressive legacy phrasing (`"CRITICAL: You MUST use this tool when..."`) with neutral guidance (`"Use this tool when..."`).
- **Parallel tool calling:** Current models natively run independent tool calls in parallel (speculative searches, multi-file reads, parallel bash—watch for local system bottlenecks).
  - **Maximize parallelism (`<use_parallel_tool_calls>`):** Instruct Claude to invoke all independent tool calls simultaneously (e.g., reading 3 files in 3 parallel calls), keep dependent calls sequential, and **never** use placeholders or guess missing parameters.
  - **Sequential fallback:** `"Execute operations sequentially with brief pauses between each step to ensure stability."`
  - **Fable 5.1 long agent loops:** Send the parallel-calls instruction as a turn-scoped system message after each round of tool results.

## 2. Long-Horizon Reasoning & Multi-Window State Tracking [Claude docs]

| Pattern | Prompt / State Rule |
| --- | --- |
| **Auto-compaction awareness** | On `Sonnet 5`, `Sonnet 4.6`, `Haiku 4.5`, tell Claude explicitly if the harness auto-compacts so it does not wrap up early. |
| **Multi-window startup** | Window 1 writes tests (`tests.json`) + `init.sh`; forbid removing/editing tests. Later windows run `pwd`, review `progress.txt`, `tests.json`, and `git` log, and run a smoke test before coding. |
| **State & UI verification** | Track status in `tests.json`, session notes in `progress.txt`, checkpoints in `git`, and provide browser/computer-use tools for unattended UI checks. |

## 3. Autonomy, Safety & Customer Records [Claude docs]

- **Reversibility & confirmation (Opus 4.6+):** Encourage local, reversible actions (editing files, running tests), but require user confirmation for destructive (`rm -rf`, dropping tables, deleting branches), hard-to-reverse (`git push --force`, `git reset --hard`, amending published commits), or externally visible operations (pushing code, PR/issue comments, sending messages, modifying shared infra). Forbid bypassing safety checks (`--no-verify`) or discarding unfamiliar in-progress files.
- **Financial & customer records:** Mask sensitive IDs (last 4 digits where sufficient), never send unapproved messages in a named person's name, and rely on tool/harness approval gates for money-moving actions. `[Claude docs]`

## 4. Research, Subagents & Prompt Chaining [Claude docs]

- **Research & information gathering:** Define explicit success criteria, require cross-source verification, and for complex corpora instruct Claude to maintain competing hypotheses, calibrated confidence levels in progress notes, a hypothesis tree/research notes file, and regular self-critique.
- **Subagent orchestration:** Modern models delegate natively when well-described subagent tools exist.
  - **Over-spawning (Opus 4.6, Opus 5):** May spawn subagents where direct `grep` or single-file tools are faster. Constrain with explicit criteria: use subagents for parallel, isolated-context, or independent workstreams; work directly for simple, sequential, single-file, or shared-context tasks.
- **Prompt chaining:** Still useful (alongside adaptive thinking) when you must inspect intermediate stages or enforce pipelines—most commonly **self-correction** (draft → review against criteria → refine in separate API calls so you can log, evaluate, or branch).

## 5. Agentic Coding Guardrails [Claude docs]

- **Minimizing hallucinations (`<investigate_before_answering>`):** Never speculate about unopened code; **must** read referenced or relevant files before answering codebase questions.
- **Overeagerness / overengineering (Opus 4.5, Opus 4.6):** Constrain explicitly across four axes:
  1. *Scope:* Only make requested or clearly necessary changes (no drive-by refactors, extra features, or unrequested configurability).
  2. *Documentation:* No docstrings, comments, or type annotations on untouched code; comment only non-obvious logic.
  3. *Defensive coding:* No fallback/validation for impossible internal states; validate only at system boundaries (user input, external APIs).
  4. *Abstractions:* No helpers/utilities for one-time operations or hypothetical future needs.
- **Anti-hardcoding & test-gaming:** Instruct Claude to implement general-purpose solutions using standard tools—no hardcoding for test cases, no helper-script workarounds—and to report infeasible tasks or incorrect tests rather than working around them.
- **Temporary scratchpad files:** Claude may create temporary Python scripts/files to iterate (often improves quality). Add a cleanup rule to delete helper/temporary files at task completion if a clean tree is required.

## 6. Frontend Design Guidance [Claude docs]

- Left undirected, Opus 4.5/4.6 converge on generic "AI slop" patterns. Add `<frontend_aesthetics>` targeting:
  - **Typography:** Distinctive fonts; avoid Inter, Roboto, Arial, system fonts, and overused defaults like Space Grotesk.
  - **Color & theme:** Cohesive CSS-variable palettes with dominant colors + sharp accents (drawn from IDE/cultural aesthetics); avoid purple gradients on white.
  - **Motion:** High-impact orchestrated page loads (`animation-delay` staggered reveals) using CSS-only HTML animations or Motion for React.
  - **Backgrounds & layout:** Layer CSS gradients, geometric patterns, or contextual depth rather than flat solid colors and cookie-cutter layouts; vary light/dark themes.
- *(Note: On Opus 5.5, generic "avoid AI look" prompts merely swap defaults—name specific visual anti-patterns to avoid, such as cream backgrounds, italic headline accents, numbered section labels, or pill buttons.)* `[Claude docs]`
