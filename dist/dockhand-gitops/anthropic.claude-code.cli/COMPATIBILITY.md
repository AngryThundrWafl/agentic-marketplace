# Compatibility Report: dockhand-gitops (1.0.5)

- **Target:** `anthropic.claude-code.cli`
- **Package Format:** `claude-native`
- **Adapter Version:** `0.1.0`
- **Capability Registry:** `working-tree`

## Emitted Components

| Component | Status | Adapter Version | Notes |
|---|---|---|---|
| `dockhand-gitops:skill:dockhand-gitops` | `exact` | `0.1.0` | - |
| `dockhand-gitops:native-override:claude-mcp` | `exact` | `0.1.0` | - |

## Omitted Components

- `dockhand-gitops:native-override:antigravity-plugin` (optional: true): Unsupported on anthropic.claude-code.cli (optional component omitted)
- `dockhand-gitops:native-override:antigravity-logo` (optional: true): Unsupported on anthropic.claude-code.cli (optional component omitted)
- `dockhand-gitops:native-override:antigravity-mcp` (optional: true): Unsupported on anthropic.claude-code.cli (optional component omitted)
- `dockhand-gitops:native-override:opencode-mcp` (optional: true): Unsupported on anthropic.claude-code.cli (optional component omitted)
- `dockhand-gitops:native-override:pi-mcp` (optional: true): Unsupported on anthropic.claude-code.cli (optional component omitted)

## Security Warnings

- Plugin requires external secrets/config: DOCKHAND_MCP_URL (env), DOCKHAND_MCP_AUTH_TOKEN (env)
- Claude Code MCP servers and hooks execute outside the sandbox.
