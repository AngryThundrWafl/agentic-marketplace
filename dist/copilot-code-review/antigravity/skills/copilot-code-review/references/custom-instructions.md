# Curating Repository Custom Instructions for Copilot Code Review

Reference guide for discovering repository context, authoring diff-verifiable rules, scoping path-specific files, and auditing repository-level custom instructions read by GitHub Copilot code review.

## Table of Contents

- [Repository Discovery Before Authoring](#repository-discovery-before-authoring)
- [Supported Instruction Files](#supported-instruction-files)
- [Path-Specific Instructions Schema (`applyTo` and `excludeAgent`)](#path-specific-instructions-schema-applyto-and-excludeagent)
- [Head-Branch Evaluation and Security Considerations](#head-branch-evaluation-and-security-considerations)
- [Diff-Verifiable Authoring Best Practices](#diff-verifiable-authoring-best-practices)
- [Audit Checklist for Existing Review Instructions](#audit-checklist-for-existing-review-instructions)
- [Sources (fetched 2026-12-06)](#sources-fetched-2026-12-06)

## Repository Discovery Before Authoring

Inspect the target repository before drafting or refactoring instruction files so every rule reflects real code, tooling, and boundaries rather than generic boilerplate:

1. **Stack, languages, and tooling:** Read top-level manifests and build configs (`package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, `Gemfile`, `pom.xml`, `Makefile`, `tsconfig.json`, and `.github/workflows/*.yml`) to identify languages, frameworks, package managers, and canonical lint/typecheck/test/build commands.
2. **Architecture boundaries and high-risk paths:** Map the directory layout to locate module boundaries (e.g., domain vs. transport/UI, client vs. server), generated or vendored directories, and high-risk paths such as authentication/authorization, database migrations, schema definitions, secret handling, infrastructure/deployment manifests, and CI workflows.
3. **Existing instruction sources:** Read **all** existing instruction files before proposing changes:
   - `.github/copilot-instructions.md`
   - `.github/instructions/**/*.instructions.md`
   - Root and nested `AGENTS.md`
   - `CLAUDE.md`, `GEMINI.md`, `REVIEW.md`
   Do not duplicate bulk setup docs or full command tables already maintained in `AGENTS.md`, `CLAUDE.md`, or `GEMINI.md`; extract only concise, review-relevant invariants and align with existing terminology.

## Supported Instruction Files

On GitHub.com, Copilot code review reads repository-level instructions from four mechanisms (plus organization-level instructions configured by org owners) `[Vendor]`:

| File / Path | Scope | Best Use |
| --- | --- | --- |
| `.github/copilot-instructions.md` | Repository-wide | Always-on coding standards, security invariants, architecture boundaries, and cross-cutting review expectations for Copilot across all files. |
| `.github/instructions/**/*.instructions.md` | Path-specific | Rules tailored to specific directories, languages, frameworks, or high-risk subsystems via `applyTo` globs. |
| `AGENTS.md` (root or nested directories) | Cross-agent / directory tree | Standing conventions shared across AI tools and agents; GitHub Docs state the nearest `AGENTS.md` in the directory tree takes precedence. |
| `CLAUDE.md`, `GEMINI.md`, `REVIEW.md` (repository root) | Repository-wide | Alternative root instruction files also read by Copilot code review (`REVIEW.md` is dedicated to code review). |

- **Combining repository-wide and path-specific files `[Vendor]`:** When a changed file matches one or more `.github/instructions/**/*.instructions.md` files and `.github/copilot-instructions.md` also exists, Copilot uses instructions from **both**.
- **Shared-file side effects:** `.github/copilot-instructions.md`, `AGENTS.md`, `CLAUDE.md`, and `GEMINI.md` have no `excludeAgent` frontmatter; edits to them also affect other Copilot surfaces (such as Copilot Chat). Use `REVIEW.md` or `.github/instructions/<topic>.instructions.md` with `excludeAgent: "cloud-agent"` when writing rules meant strictly for code review.
- **Conflict resolution:** Exact precedence when `REVIEW.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, and organization instructions define conflicting rules is `unverified` in fetched docs; keep rules consistent and deduplicated across all files.

## Path-Specific Instructions Schema (`applyTo` and `excludeAgent`)

Path-specific files must live under `.github/instructions/` with the `.instructions.md` suffix and begin with a valid YAML frontmatter block delimited by `---` `[Vendor]`:

```markdown
---
applyTo: "**/*.ts,**/*.tsx"
excludeAgent: "cloud-agent"
---

- Require explicit return types on exported functions.
- Validate external inputs with Zod schemas before business logic.
```

- **`applyTo` (required to auto-apply path scoping) `[Vendor]`:** Glob pattern or comma-separated list of glob patterns (e.g., `"app/models/**/*.rb"`, `"src/api/**/*.ts,src/auth/**/*.ts"`, `"*"` for current directory, `"**"` or `"**/*"` for all files). Always quote glob strings in YAML so leading `*` characters are not parsed as YAML aliases.
- **`excludeAgent` (optional) `[Vendor]`:** Excludes the file from a specific Copilot feature. Supported values in GitHub Docs:
  - `"code-review"` — Copilot code review ignores this instruction file.
  - `"cloud-agent"` — Copilot cloud agent ignores this instruction file (useful for review-only `.instructions.md` files).
  - Omit `excludeAgent` when instructions should apply to both features.
- **Frontmatter scope:** `applyTo` and `excludeAgent` apply only to `.github/instructions/**/*.instructions.md` files—never add them to `.github/copilot-instructions.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, or `REVIEW.md`.
- **Glob specificity:** Match `applyTo` patterns to real repository directories and extensions (e.g., `"db/migrations/**/*.sql"` instead of `"**/*"` for SQL rules) so unrelated diffs do not trigger noisy review comments.
- **Excluded artifacts:** Copilot code review already skips certain generated/binary artifacts such as some lockfiles (e.g., `Gemfile.lock`), log files, and SVG files `[Vendor]`; avoid writing review rules targeting files Copilot skips.

## Head-Branch Evaluation and Security Considerations

When reviewing a pull request, Copilot code review reads repository instruction files from the **head branch** (the PR's source branch), not the base branch `[Vendor]`.

- **Benefit:** Maintainers can iterate on and test instruction changes in the same pull request before merging.
- **Security risk:** Any PR author (including external fork contributors) can modify `.github/copilot-instructions.md`, `.github/instructions/**/*.instructions.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, or `REVIEW.md` in a PR to steer Copilot's review. Protect instruction files with `CODEOWNERS` and human review gates before merging.

## Diff-Verifiable Authoring Best Practices

Copilot code review evaluates **pull request diffs** with repository context. Every rule should be observable from changed code and adjacent context:

- **No documented 4,000-character hard cap `[Vendor]`:** Current GitHub Docs do not enforce a 4,000-character cutoff for custom instruction files. However, GitHub Docs emphasize keeping instructions concise and focused—large or cluttered files reduce precision (the onboarding template recommends keeping `.github/copilot-instructions.md` under 2 pages).
- **One concept per line `[Vendor]`:** Write short, clear, imperative Markdown bullets explaining a single check per line so Copilot applies each rule reliably.
- **Make rules diff-verifiable:** Specify concrete patterns, invariants, error-handling requirements, or test expectations a reviewer can confirm from a diff. Avoid vague advice ("write clean code") or instructions requiring live execution Copilot cannot run.
  - **Good:** `Flag raw SQL string interpolation in src/db/**; require parameterized queries via sql\`...\`.`
  - **Avoid:** `Ensure the database queries perform well in production.`
  - **Good:** `Flag changes to public API routes in src/routes/** that omit input schema validation or corresponding integration tests.`
  - **Avoid:** `Run npm test before approving.`
- **Give concrete examples `[Vendor]`:** Include brief good vs. avoid code snippets for subtle style, concurrency, or security rules.
- **Avoid unsupported directives `[Vendor]`:** Custom instructions do not guarantee policy compliance (`[Vendor]`) and should focus on code/review criteria rather than attempting to override GitHub's review UI or model selection.

## Audit Checklist for Existing Review Instructions

When reviewing or refactoring a repository's Copilot review instructions:

1. **Inventory all sources:** Read `.github/copilot-instructions.md`, `.github/instructions/**/*.instructions.md`, root and nested `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, and `REVIEW.md`.
2. **Validate YAML frontmatter:** Check every `.github/instructions/**/*.instructions.md` file for valid `---` fences, quoted `applyTo` globs, valid `excludeAgent` values (`"code-review"` or `"cloud-agent"` only), and confirm non-`.instructions.md` files do not contain `applyTo`/`excludeAgent` frontmatter.
3. **Verify glob coverage and specificity:** Test that each `applyTo` pattern matches real paths/extensions in the repository and flag overly broad globs (`"**/*"`) or unintended overlaps across `.instructions.md` files.
4. **Tighten scoping:** Move language-, framework-, or directory-specific rules out of `.github/copilot-instructions.md` into `.github/instructions/<topic>.instructions.md` with tight `applyTo` globs so irrelevant rules do not fire on unrelated PRs.
5. **Eliminate contradictions and bulk boilerplate:** Resolve conflicting rules across `.github/copilot-instructions.md`, `.instructions.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, and `REVIEW.md`, remove non-verifiable prose or duplicated setup docs, and keep each check concise and diff-verifiable.
6. **Report head-branch note:** Remind the user that Copilot reads custom instruction files from the PR's head branch when a code review runs.

## Sources (fetched 2026-12-06)

- `[Vendor]` Adding repository custom instructions for GitHub Copilot: `https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/add-custom-instructions/add-repository-instructions`
- `[Vendor]` Custom instructions for GitHub Copilot (concepts): `https://docs.github.com/en/copilot/concepts/prompting-and-context/custom-instructions`
- `[Vendor]` Support for different types of custom instructions: `https://docs.github.com/en/copilot/reference/custom-instructions-support`
- `[Vendor]` Using GitHub Copilot code review: `https://docs.github.com/en/copilot/how-tos/use-copilot-agents/use-code-review`
- `[Vendor]` GitHub Copilot code review concepts: `https://docs.github.com/en/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/code-review`
