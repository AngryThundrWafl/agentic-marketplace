---
name: copilot-code-review
description: Requests or re-requests GitHub Copilot online code reviews on pull requests via gh CLI, REST API, GitHub UI, or repository rulesets, and curates repository-level Copilot instruction files for code review. Use when a user asks to ask Copilot to review a PR, re-request a review, configure automatic PR reviews or review effort, or write and audit Copilot code review instructions.
compatibility: Requires gh CLI v2.88+ authenticated to GitHub.com and network access for remote PR review requests; local instruction curation requires only file read/write access.
metadata:
  version: "1.0.0"
---

# GitHub Copilot Code Review

Trigger online GitHub Copilot code reviews on pull requests and curate repository-level custom instructions so Copilot reviews enforce project standards.

## Scope Boundary

- **In scope:** Requesting or re-requesting Copilot PR code reviews (GitHub.com UI, `gh` CLI, REST API, repository/organization rulesets), configuring review effort or auto-approval settings, and authoring or auditing repository custom instructions for Copilot code review.
- **Out of scope:** Copilot cloud/coding agent workflows. Use `@copilot` **only** as a `--reviewer` or `--add-reviewer` value. Never post `@copilot` in PR comments or mentions, never pass `--assignee` or `--add-assignee` with `@copilot`, and never run `gh agent-task`, because those trigger autonomous cloud-agent coding sessions instead of PR code reviews.

## Workflow

1. **Identify the task mode and load only the matching leaf reference:**
   - **PR review request / automation:** Read [references/requesting-reviews.md](references/requesting-reviews.md), then inspect local repository, host, and PR state (`gh --version`, `gh auth status`, `gh repo view --json isFork,viewerPermission`, `gh pr view`) before proposing commands.
   - **Custom instructions curation:** Read [references/custom-instructions.md](references/custom-instructions.md), then inspect all instruction sources in the repository (`.github/copilot-instructions.md`, `.github/instructions/**/*.instructions.md`, root and nested `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `REVIEW.md`) before proposing edits.
2. **Confirm prerequisites and permissions:** Verify Copilot code review eligibility (supported plan or org-enabled license-free access, not blocked by external-license policies, and on GitHub.com rather than GitHub Enterprise Server when using `gh` `@copilot`).
3. **Gate remote write actions on explicit user confirmation:** Ask the user before running commands that create or modify remote pull requests, trigger a live Copilot review (`gh pr create`, `gh pr edit`, `POST .../copilot-code-review`), or alter repository rulesets/settings, because these actions consume AI credits and may notify collaborators or modify remote state.
4. **Execute and verify:**
   - For PR reviews, run the confirmed CLI or REST call and verify the pending review state (`PENDING` or Copilot listed under requested reviewers).
   - For custom instructions, validate YAML frontmatter (`applyTo`, `excludeAgent`) on `.instructions.md` files, note that Copilot reads instructions from the PR's head branch (so PR authors control them), and keep guidance concise and verifiable against a diff.
