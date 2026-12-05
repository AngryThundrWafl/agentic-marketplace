# Permission Matrix — `anysphere.cursor.ide`

| Canonical Permission | Privilege Level | Native Mapping (`anysphere.cursor.ide`) | Enforcement Notes |
|---|---|---|---|
| `read-only` | 1 | Skill instructions + Cursor IDE tool approval prompts | `allowed-tools` is a hint only; enforce read-only at tool/server layer. |
| `restricted-shell` | 2 | **No equivalent — fail closed** | Cursor plugins do not define a portable shell command allowlist. |
| `approval-required` | 2 | Interactive user confirmation in Cursor Agent chat | Preserved by Cursor's default MCP/tool confirmation prompt. |
| `tool-exclusion` | 1 | **No equivalent — fail closed** | Cursor `mcp.json` does not enforce client-side `enabledTools`; use server-side allowlist (e.g. `MCP_TOOLS_ALLOW`). |
| `auth-required` | 2 | `${env:VAR}` interpolation in `mcp.json` | Secrets never embedded in emitted plugin packages. |
