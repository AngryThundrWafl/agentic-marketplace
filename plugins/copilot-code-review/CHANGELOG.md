# Changelog

## 2.0.0 (2026-12-06)

- **Breaking scope change:** Removed PR review-requesting and review-configuration workflows (`references/requesting-reviews.md`, `gh` CLI/REST API review triggers, repository rulesets, review effort, and auto-approval settings) so the plugin focuses strictly on building and auditing repository-curated custom instructions for GitHub Copilot code review.
- Rewrote `SKILL.md` and strengthened `references/custom-instructions.md` with structured repository discovery (stack, build/test commands, architecture boundaries, high-risk paths, existing instruction files), diff-verifiable instruction authoring, `applyTo`/`excludeAgent` YAML frontmatter validation, glob specificity checks, and cross-file consistency auditing.
- Updated `agent-plugin/plugin.json`, `meta.json` suggested prompts, and `README.md` prerequisites to reflect local custom-instruction curation only.

## 1.0.0 — 2026-12-06

- Initial release of the `copilot-code-review` plugin and skill for requesting GitHub Copilot online PR code reviews and curating repository-level custom instructions.
