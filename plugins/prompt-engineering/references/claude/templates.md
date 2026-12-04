---
name: Condensed Claude prompt templates
covers: Condensed Claude starter prompt skeletons (general task, agentic/coding, long-context grounded Q&A, large tool catalogs via Tool Search/PTC, server compaction, context editing, Memory tool)
---

# Condensed Claude Prompt Templates

All skeletons below are condensed `[General]` syntheses unless marked `[Claude docs]` (verbatim). Apply target-model overrides when customizing.

## 1. Claude General Task `[General]`

Pair with `thinking: {"type": "adaptive"}` (or default), explicit `output_config.effort`, no sampling params (`temperature`/`top_p`), and no last-turn assistant prefill. `[Claude docs]`

```text
[system]
You are a [domain] specialist helping [audience].
If required facts are missing, say "I don't have enough information to confidently assess this" rather than guessing.
Write smoothly flowing prose paragraphs (use bullet lists only for discrete items). Respond directly without preamble.

[user]
<context>{{domain_context}}</context>
<examples>
  <example><input>...</input><output>...</output></example> <!-- 3-5 diverse examples [Claude docs] -->
</examples>
<instructions>
1. [Step 1] — [Brief "why" explaining why this constraint matters].
2. [Step 2]
</instructions>
<input>{{user_input}}</input>
```

- For strict JSON, pass `output_config.format` (`type: "json_schema"`, `additionalProperties: false`); keep reasoning fields out of the schema to prevent `reasoning_extraction` refusals. `[Claude docs]`

## 2. Claude Agentic / Coding `[General]`

Pair with `max_tokens: 128000` + streaming, `tool_choice: {"type": "auto"}`, and (for raw API callers) append-only history passing `thinking`/`redacted_thinking` unchanged. `[Claude docs]`

```text
[system]
You are a software engineering agent working in the repository.
Implement requested changes directly using tools rather than only suggesting them; read files before answering or editing.
Invoke independent read/search calls in parallel; keep dependent steps sequential and never guess missing parameters.
Make only requested changes (no unrequested refactors, docstrings on untouched code, or speculative helpers).
Ask before destructive, hard-to-reverse, or externally visible actions. Clean up temporary scratchpad files when done.

[Insert target model verification gate from target Claude model card: claude/fable-5-2.md, opus-5-5.md, sonnet-5-5.md, or haiku-5-5.md]
```

- Add Fable 5.2 code-ownership wording only when refactoring/consolidation is wanted, and add Sonnet 5.5 review-cap wording at `xhigh`/`max` when avoiding extra reviewer subagents. `[Claude docs]` `[General]`

## 3. Claude Long-Context Grounded Q&A (20k+ Tokens) `[General]`

Place data at the top and query at the bottom. Keep Citations separate from `output_config.format` (combining them returns `400`). `[Claude docs]`

```text
[system]
Answer strictly from the provided documents, ignoring outside memory. If unsupported, state "No relevant quotes found."

[user]
<documents>
  <document index="1"><source>{{source_name}}</source><document_content>{{document_text}}</document_content></document>
</documents>
<instructions>Extract verbatim numbered passages in <quotes> first, then write your answer in <info> citing those quote numbers.</instructions>
<query>{{question}}</query>
```

## 4. Large Tool Catalogs, Server Compaction & Memory `[Claude docs]`

- **Tool Search (`>=10` tools / `>10k` tokens):** Pair `tool_search_tool_regex_20251119` or `_bm25_20251119` with `defer_loading: true` on rare tools, keeping the search tool plus 3–5 frequent tools non-deferred (all-deferred → `400`; omit `cache_control` on deferred tools). Instruct Claude to search for tool schemas before guessing parameters.
- **Programmatic Tool Calling (PTC):** Set `allowed_callers: ["code_execution_20260120"]` on fan-out/filter tools so loops and aggregations execute in Python without polluting context (`disable_parallel_tool_use` incompatible; `strict: true` + `allowed_callers` SDK matrix `unverified`).
- **Compaction & Context Editing:** With `compact-2026-01-12` (`compact_20260112`), custom `instructions` (`<=16,384` chars) *replace* the default summary prompt completely—require verbatim restatement of the original question, active constraints, and decisions; set `pause_after_compaction: true` to inspect/re-inject turns. For `context-management-2025-06-27`, `clear_tool_uses_20250919` leaves placeholders and breaks prefix cache from the edit point (clear enough tokens to outweigh re-caching); `clear_thinking_20251015` prunes old thinking blocks (`keep` cache behavior on preserved-thinking `5.2`/`5.5` `unverified`).
- **Memory Tool (`memory_20250818`):** Auto-injects a protocol to check `/memories` first; enforce trailing-slash path containment and sanitize untrusted content before writes to prevent persistent memory poisoning.
