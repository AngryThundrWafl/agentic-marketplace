# Compatibility Report: dockhand-gitops (1.0.5)

- **Target:** `google.antigravity.app`
- **Package Format:** `antigravity-native`
- **Adapter Version:** `0.2.0`
- **Capability Registry:** `working-tree`

## Emitted Components

| Component | Status | Adapter Version | Notes |
|---|---|---|---|
| `dockhand-gitops:skill:dockhand-gitops` | `exact` | `0.2.0` | - |
| `dockhand-gitops:native-override:antigravity-plugin` | `exact` | `0.2.0` | - |
| `dockhand-gitops:native-override:antigravity-logo` | `exact` | `0.2.0` | - |
| `dockhand-gitops:native-override:antigravity-mcp` | `exact` | `0.2.0` | - |

## Omitted Components

- `dockhand-gitops:native-override:claude-mcp` (optional: true): Unsupported on google.antigravity.app (optional component omitted)
- `dockhand-gitops:native-override:opencode-mcp` (optional: true): Unsupported on google.antigravity.app (optional component omitted)
- `dockhand-gitops:native-override:pi-mcp` (optional: true): Unsupported on google.antigravity.app (optional component omitted)

## Security Warnings

- Plugin requires external secrets/config: DOCKHAND_MCP_URL (env), DOCKHAND_MCP_AUTH_TOKEN (env)
