# dockhand-gitops

Portable Agent Plugin (`Agent Plugins v1.0.0`, `Google Antigravity v1`, `Claude Code`, `OpenCode`, and `Pi`) for observing, validating, and safely managing multi-host GitOps Docker stacks via [`strausmann/mcp-dockhand`](https://github.com/strausmann/mcp-dockhand).

## Prerequisites

- A running `mcp-dockhand` (`v1.19.0+`) Streamable HTTP endpoint (for example, `https://intel-nuc.<tailnet>.ts.net/mcp` fronted by Tailscale Serve).
- Environment variables (or Antigravity plugin variables) available to the agent runtime:
  - `DOCKHAND_MCP_URL` — full `/mcp` endpoint URL.
  - `DOCKHAND_MCP_AUTH_TOKEN` — Bearer token matching `MCP_AUTH_TOKEN` on `mcp-dockhand`.
- Access to the GitOps Compose repository (local checkout or `gh` CLI) for desired-state comparison.

## Per-Harness Setup

| Harness | Manifest / MCP Config | Setup Notes |
| --- | --- | --- |
| **Google Antigravity** (`agy`) | `.antigravity-plugin/plugin.json` + `mcp_config.json` | Synthesized from `mcp.spec.json` + `meta.json`. Installs disabled until `DOCKHAND_MCP_URL` and `DOCKHAND_MCP_AUTH_TOKEN` are configured under `/plugin` or Customizations UI. `mcp_config.json` enforces the 38-tool `enabledTools` allowlist (`33` read/diagnostic + `5` container lifecycle tools). |
| **Claude Code** | `.claude-plugin/marketplace.json` + `.mcp.json` | Emitted from `mcp.spec.json`; reads `${DOCKHAND_MCP_URL}` and `${DOCKHAND_MCP_AUTH_TOKEN}` from env. Note: Claude `.mcp.json` does not enforce `enabledTools` client-side (use `MCP_TOOLS_ALLOW` on the server). |
| **Cursor** | `.cursor-plugin/marketplace.json` + `mcp.json` | Emitted from `mcp.spec.json`; reads `${env:DOCKHAND_MCP_URL}` and `${env:DOCKHAND_MCP_AUTH_TOKEN}`. Note: Cursor `mcp.json` does not enforce `enabledTools` client-side (use `MCP_TOOLS_ALLOW`). |
| **GitHub Copilot / Codex** | `plugin.json` (skills-only MCP) | Agent Plugins `1.0.0` `mcp.json` forbids credential headers and `${VAR}` URL placeholders, so `mcp.json` is intentionally omitted from `portable/`. Configure the MCP server in `~/.copilot/mcp-config.json` (see below). |
| **OpenCode** | `opencode.json` + `.opencode/skills/` | Emitted from `mcp.spec.json`; reads `{env:DOCKHAND_MCP_URL}` and `{env:DOCKHAND_MCP_AUTH_TOKEN}`. Use `MCP_TOOLS_ALLOW` on the server for tool allowlisting. |
| **Pi** (`@earendil-works/pi-coding-agent`) | `extensions/index.js` + `extensions/mcp-servers.json` + `skills/` | Emitted from `mcp.spec.json`; reads `DOCKHAND_MCP_URL` and `DOCKHAND_MCP_AUTH_TOKEN` from `process.env`, forwards the 38-tool `enabledTools` allowlist and `timeoutSeconds: 60` to `pi-runtime.js`, and skips registration cleanly when absent or invalid. |

### GitHub Copilot Manual MCP Configuration

Add the `dockhand` server to `~/.copilot/mcp-config.json`:

```json
{
  "mcpServers": {
    "dockhand": {
      "type": "http",
      "url": "https://intel-nuc.<tailnet>.ts.net/mcp",
      "headers": {
        "Authorization": "Bearer ${DOCKHAND_MCP_AUTH_TOKEN}"
      }
    }
  }
}
```

### Optional Server-Side Filtering (`mcp-dockhand` Newer Than `v1.19.0`)

`mcp-dockhand` `v1.19.0` exposes the full Dockhand API on the server side, so Antigravity and Pi (`pi-runtime.js`) enforce `enabledTools` from [`mcp.spec.json`](mcp.spec.json) client-side while Claude Code, Cursor, Copilot, Codex, and OpenCode rely on skill guardrails. When running a newer `mcp-dockhand` release that supports `MCP_TOOLS_ALLOW`, you can mirror the exact 38-tool allowlist on the server via `MCP_TOOLS_ALLOW` (see [`agent-plugin/skills/dockhand-gitops/references/tools-and-guardrails.md`](agent-plugin/skills/dockhand-gitops/references/tools-and-guardrails.md)).

## Contents

- `agent-plugin/plugin.json` — Agent Plugins `v1.0.0` manifest.
- `mcp.spec.json` — Single-source declarative MCP configuration compiled across Claude Code, Cursor, Google Antigravity, OpenCode, and Pi.
- `meta.json` — Internal target matrix, `enabledTools` parity status, secret declarations, and Antigravity manifest metadata (`displayName`, `logo`, `suggestedPrompts`).
- `assets/logo.svg` — Bundled plugin icon copied into Antigravity packages.
- `agent-plugin/skills/dockhand-gitops/SKILL.md` — End-to-end GitOps validation and confirmation-gated container lifecycle workflow.
- `agent-plugin/skills/dockhand-gitops/references/tools-and-guardrails.md` — Verified `v1.19.0` 38-tool allowlist and excluded high-risk tools.
- `agent-plugin/skills/dockhand-gitops/references/gitops-validation.md` — GitOps topology, desired-vs-live validation checklist, and report template.

## Install in Google Antigravity

Install the pre-built, self-contained Antigravity package directly from `main` (no local clone or build required), then configure `DOCKHAND_MCP_URL` and `DOCKHAND_MCP_AUTH_TOKEN` in `/plugin` or **Customizations > Installed**:

```bash
agy plugin install https://github.com/AngryThundrWafl/agentic-marketplace/tree/main/dist/dockhand-gitops/antigravity
```

## Changelog

See [`CHANGELOG.md`](CHANGELOG.md) for the full release history.
