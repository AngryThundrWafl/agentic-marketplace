# Permission Matrix — `openai.codex.cli`

| Canonical Permission | Privilege Level | Native Mapping (`openai.codex.cli`) | Enforcement Notes |
|---|---|---|---|
| `read-only` | 1 | Skill instructions + Codex CLI sandbox/approval mode | `allowed-tools` is advisory only; Codex runtime sandbox enforces read-only boundaries. |
| `restricted-shell` | 2 | **No equivalent — fail closed** | Portable plugin manifest defines no per-skill shell command allowlist. |
| `approval-required` | 2 | Interactive Codex approval policy (`ask`) | Preserved by Codex approval workflow. |
| `tool-exclusion` | 1 | **No equivalent — fail closed** | Enforce MCP tool filtering server-side (e.g. `MCP_TOOLS_ALLOW`). |
| `auth-required` | 2 | Marketplace `policy.authentication` (`ON_INSTALL` / `ON_FIRST_USE`) + external env | Secrets never embedded in emitted plugin packages. |
