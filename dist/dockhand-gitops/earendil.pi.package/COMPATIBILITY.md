# Compatibility Report: dockhand-gitops (1.0.5)

- **Target:** `earendil.pi.package`
- **Package Format:** `pi-package`
- **Adapter Version:** `0.1.0`
- **Capability Registry:** `working-tree`

## Emitted Components

| Component | Status | Adapter Version | Notes |
|---|---|---|---|
| `dockhand-gitops:skill:dockhand-gitops` | `exact` | `0.1.0` | - |
| `dockhand-gitops:native-override:pi-mcp` | `exact` | `0.1.0` | - |

## Omitted Components

- `dockhand-gitops:native-override:antigravity-plugin` (optional: true): Unsupported on earendil.pi.package (optional component omitted)
- `dockhand-gitops:native-override:antigravity-logo` (optional: true): Unsupported on earendil.pi.package (optional component omitted)
- `dockhand-gitops:native-override:antigravity-mcp` (optional: true): Unsupported on earendil.pi.package (optional component omitted)
- `dockhand-gitops:native-override:claude-mcp` (optional: true): Unsupported on earendil.pi.package (optional component omitted)
- `dockhand-gitops:native-override:opencode-mcp` (optional: true): Unsupported on earendil.pi.package (optional component omitted)

## Security Warnings

- Plugin requires external secrets/config: DOCKHAND_MCP_URL (env), DOCKHAND_MCP_AUTH_TOKEN (env)
- Requires environment variables (DOCKHAND_MCP_URL, DOCKHAND_MCP_AUTH_TOKEN) for the bundled Pi MCP extension.
