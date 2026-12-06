---
name: copilot-code-review
description: Creates, refactors, and audits repository-curated custom instructions for GitHub Copilot code review (.github/copilot-instructions.md, .github/instructions/**/*.instructions.md, and REVIEW.md aligned with AGENTS.md, CLAUDE.md, and GEMINI.md). Use when a user asks to author, tailor, organize, or audit Copilot code review instructions for a repository.
compatibility: Local repository file read/write access only.
metadata:
  version: "2.0.0"
---

# GitHub Copilot Code Review Instructions

Build and audit repository-curated custom instruction files so GitHub Copilot code review enforces concise, diff-verifiable project standards.

## Scope Boundary

- **In scope:** Discovering repository context and authoring, refactoring, or auditing `.github/copilot-instructions.md`, `.github/instructions/**/*.instructions.md`, and `REVIEW.md` while keeping alignment with `AGENTS.md`, `CLAUDE.md`, and `GEMINI.md`.
- **Out of scope:** Triggering or automating pull request reviews, modifying repository settings, or running Copilot cloud/coding agent task workflows.

## Workflow

1. **Read the custom-instructions reference first:**
   Read [references/custom-instructions.md](references/custom-instructions.md) before inspecting or proposing edits to instruction files.

2. **Inspect the target repository thoroughly:**
   - **Stack, languages, and verification commands:** Inspect package manifests, build files, and CI configs to identify languages, frameworks, and canonical lint, typecheck, test, and build commands.
   - **Architecture boundaries and high-risk paths:** Map directory structure, module boundaries, generated/vendored directories, and high-risk paths (auth, database migrations, schemas, secrets, infra, CI).
   - **Existing instruction sources:** Read all present files across `.github/copilot-instructions.md`, `.github/instructions/**/*.instructions.md`, root and nested `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, and `REVIEW.md`.

3. **Synthesize or audit concise, diff-verifiable review instructions:**
   - Place repository-wide invariants in `.github/copilot-instructions.md` (or `REVIEW.md` for review-only repo-wide rules) and move language- or directory-specific checks into `.github/instructions/<topic>.instructions.md` with tight `applyTo` globs and optional `excludeAgent` (`"cloud-agent"` or `"code-review"`).
   - Write short, imperative, one-concept-per-line rules that Copilot can verify directly from a PR diff, and stay consistent with existing `AGENTS.md` / `CLAUDE.md` / `GEMINI.md` files without duplicating bulk boilerplate.

4. **Verify and summarize:**
   - Validate YAML frontmatter syntax (`---` delimiters, quoted `applyTo` patterns, valid `excludeAgent` values) on all `.instructions.md` files, confirm `applyTo` globs match actual repository paths without unnecessary breadth or overlap, and verify zero contradictions across all repository instruction files.
   - Note in your summary that GitHub Copilot code review reads custom instruction files from the PR's head branch when a code review runs.
