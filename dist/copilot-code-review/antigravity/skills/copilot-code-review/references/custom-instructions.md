# Curating Repository Custom Instructions for Copilot Code Review

Reference guide for structuring, scoping, and maintaining repository-level custom instructions read by GitHub Copilot code review.

## Table of Contents

- [Supported Instruction Files](#supported-instruction-files)
- [Path-Specific Instructions Schema (`applyTo` and `excludeAgent`)](#path-specific-instructions-schema-applyto-and-excludeagent)
- [Head-Branch Evaluation and Security Considerations](#head-branch-evaluation-and-security-considerations)
- [Length, Scope, and Authoring Best Practices](#length-scope-and-authoring-best-practices)
- [Audit Checklist for Existing Review Instructions](#audit-checklist-for-existing-review-instructions)
- [Sources (fetched 2026-12-06)](#sources-fetched-2026-12-06)

## Supported Instruction Files

On GitHub.com, Copilot code review reads repository-level instructions from four mechanisms (plus organization-level instructions configured by org owners) `[Vendor]`:

| File / Path | Scope | Best Use |
| --- | --- | --- |
| `.github/copilot-instructions.md` | Repository-wide | Always-on coding standards, security rules, architecture defaults, and review expectations for Copilot across all files. |
| `.github/instructions/**/*.instructions.md` | Path-specific | Rules tailored to specific directories, languages, or frameworks via `applyTo` globs. |
| `AGENTS.md` (root or nested directories) | Cross-agent / directory tree | Standing conventions shared across AI tools and agents; GitHub Docs state the nearest `AGENTS.md` in the directory tree takes precedence. |
| `CLAUDE.md`, `GEMINI.md`, `REVIEW.md` (repository root) | Repository-wide | Alternative root instruction files also read by Copilot code review. |

- **Combining repository-wide and path-specific files `[Vendor]`:** When a changed file matches one or more `.github/instructions/**/*.instructions.md` files and `.github/copilot-instructions.md` also exists, Copilot uses instructions from **both**.
- **Shared-file side effects:** `.github/copilot-instructions.md`, `AGENTS.md`, `CLAUDE.md`, and `GEMINI.md` have no `excludeAgent` frontmatter; edits to them also affect other Copilot surfaces (such as Copilot Chat). Use `REVIEW.md` or `.github/instructions/*.instructions.md` with `excludeAgent: "cloud-agent"` when writing rules meant only for code review.
- **Conflict resolution:** Exact precedence when `REVIEW.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, and organization instructions define conflicting rules is `unverified` in fetched docs; keep rules consistent and deduplicated across files.

## Path-Specific Instructions Schema (`applyTo` and `excludeAgent`)

Path-specific files must live under `.github/instructions/` with the `.instructions.md` suffix and begin with a YAML frontmatter block `[Vendor]`:

```markdown
---
applyTo: "**/*.ts,**/*.tsx"
excludeAgent: "cloud-agent"
---

- Prefer explicit return types on exported functions.
- Validate external inputs with Zod schemas before business logic.
```

- **`applyTo` (required to auto-apply path scoping) `[Vendor]`:** Glob pattern or comma-separated list of glob patterns (e.g., `"app/models/**/*.rb"`, `"*"` for current directory, `"**"`, or `"**/*"` for all files).
- **`excludeAgent` (optional) `[Vendor]`:** Excludes the file from a specific Copilot feature. Supported values in GitHub Docs:
  - `"code-review"` — Copilot code review ignores this instruction file.
  - `"cloud-agent"` — Copilot cloud agent ignores this instruction file (useful for review-only `.instructions.md` files).
  - Omit `excludeAgent` when instructions should apply to both features.
- **Frontmatter scope:** `applyTo` and `excludeAgent` apply only to `.github/instructions/**/*.instructions.md` files, not to `.github/copilot-instructions.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, or `REVIEW.md`.

## Head-Branch Evaluation and Security Considerations

When reviewing a pull request, Copilot code review reads repository instruction files from the **head branch** (the PR's source branch), not the base branch `[Vendor]`.

- **Benefit:** Maintainers can test instruction changes in the same pull request before merging.
- **Security risk:** Any PR author (including external fork contributors) can modify `.github/copilot-instructions.md`, `.github/instructions/**/*.instructions.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, or `REVIEW.md` in a PR to steer Copilot's review. Protect instruction files with `CODEOWNERS` or branch rulesets, and avoid counting Copilot approvals toward merge requirements on repositories accepting untrusted PRs.

## Length, Scope, and Authoring Best Practices

- **No documented 4,000-character hard cap `[Vendor]`:** Current GitHub Docs do not enforce a 4,000-character cutoff for custom instruction files. However, GitHub Docs emphasize keeping instructions concise and focused—large or cluttered files reduce precision (the onboarding template recommends keeping `.github/copilot-instructions.md` under 2 pages).
- **One concept per line `[Vendor]`:** Write short, clear, imperative Markdown bullets explaining a single rule per line so Copilot applies each check reliably.
- **Give concrete examples `[Vendor]`:** Include brief good vs. avoid code snippets for subtle style or security rules.
- **Avoid unsupported directives `[Vendor]`:** Custom instructions do not guarantee policy compliance (`[Vendor]`) and should focus on code/review criteria rather than attempting to override GitHub's review UI or model selection.

## Audit Checklist for Existing Review Instructions

When reviewing or refactoring a repository's Copilot review instructions:

1. Read **all** applicable instruction files before editing: `.github/copilot-instructions.md`, `.github/instructions/**/*.instructions.md`, root and nested `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `REVIEW.md`, and note any organization-level instructions.
2. Verify every `.instructions.md` file has valid YAML frontmatter with `applyTo` (if meant to auto-apply to paths) and check `excludeAgent` (`"code-review"` vs. `"cloud-agent"`).
3. Move language- or directory-specific rules out of `.github/copilot-instructions.md` into `.github/instructions/<topic>.instructions.md` with tight `applyTo` globs so irrelevant rules do not fire on unrelated PRs.
4. Deduplicate rules and flag overlapping `applyTo` globs or contradictions across `.github/copilot-instructions.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, and `REVIEW.md`.
5. Keep each rule concrete, verifiable against a PR diff, and concise.

## Sources (fetched 2026-12-06)

- `[Vendor]` Adding repository custom instructions for GitHub Copilot: `https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/add-custom-instructions/add-repository-instructions`
- `[Vendor]` Custom instructions for GitHub Copilot (concepts): `https://docs.github.com/en/copilot/concepts/prompting-and-context/custom-instructions`
- `[Vendor]` Support for different types of custom instructions: `https://docs.github.com/en/copilot/reference/custom-instructions-support`
- `[Vendor]` Using GitHub Copilot code review: `https://docs.github.com/en/copilot/how-tos/use-copilot-agents/use-code-review`
- `[Vendor]` GitHub Copilot code review concepts: `https://docs.github.com/en/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/code-review`
