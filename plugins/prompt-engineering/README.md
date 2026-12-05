# prompt-engineering

A portable Agent Plugins v1.0.0 and Google Antigravity v1 package providing a self-contained **Prompting Reference Pack** ([`references/pack/`](agent-plugin/skills/prompt-creator/references/pack)) and two progressive-disclosure skills (`skill-creator` and `prompt-creator`) for Claude, OpenAI GPT-6, Google Gemini, and open-weight model families.

## Contents

### Bundled Reference Pack ([`agent-plugin/skills/prompt-creator/references/pack/`](agent-plugin/skills/prompt-creator/references/pack))

Every file under [`agent-plugin/skills/prompt-creator/references/pack/`](agent-plugin/skills/prompt-creator/references/pack) (30 leaf documents organized by family under `claude/`, `openai/`, `gemini/`, `open-weight/`, and `shared/`) is a self-contained, single-topic **leaf document** maintained once inside `agent-plugin/` (linked directly by `prompt-creator` via `references/pack/...` and by `skill-creator` via `../prompt-creator/references/pack/...`) and distilled from official Claude Platform documentation, OpenAI API docs, Google Gemini API docs and DeepMind model cards, open-weight model cards/vendor guides, and the Agent Plugins / Agent Skills specifications (see [`SOURCES.md`](SOURCES.md) for exact URLs, fetch dates, and the model lifecycle/deprecation policy). Claims are tagged `[Claude docs]`, `[Vendor]`, or `[General]`, and gaps where sources are silent are marked `unverified`.

See [`prompt-creator/SKILL.md`](agent-plugin/skills/prompt-creator/SKILL.md) for the family-grouped routing table across all 30 pack files.

### Skills (`agent-plugin/skills/`)

| Skill | Purpose | Workflow / Gate Docs |
| --- | --- | --- |
| [`skill-creator`](agent-plugin/skills/skill-creator/SKILL.md) | Create, update, and audit portable Agent Skills (`agentskills.io`). | [`authoring-guide.md`](agent-plugin/skills/skill-creator/references/authoring-guide.md), [`checklist.md`](agent-plugin/skills/skill-creator/references/checklist.md) |
| [`prompt-creator`](agent-plugin/skills/prompt-creator/SKILL.md) | Design, version, and test prompts using the 8-section output contract. | [`authoring-guide.md`](agent-plugin/skills/prompt-creator/references/authoring-guide.md), [`checklist.md`](agent-plugin/skills/prompt-creator/references/checklist.md) |

## Scope & Manifests

- Portable manifest: `agent-plugin/plugin.json` (`https://agent-plugins.org/schemas/1.0.0/plugin.schema.json`).
- Antigravity manifest: synthesized from `agent-plugin/plugin.json` + `meta.json` `antigravity` metadata (`https://antigravity.google/schemas/v1/plugin.json`) + `assets/logo.svg`.
- No `mcp.json` / `mcp_config.json` servers are included in this plugin.

## Install in Google Antigravity

Install the pre-built, self-contained Antigravity package directly from `main` (no local clone or build required):

```bash
agy plugin install https://github.com/AngryThundrWafl/agentic-marketplace/tree/main/dist/prompt-engineering/antigravity
```

## Changelog

See [`CHANGELOG.md`](CHANGELOG.md) for the full release history.
