#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

ISOLATED_HOME="$(mktemp -d)"
trap 'rm -rf "$ISOLATED_HOME"' EXIT
export HOME="$ISOLATED_HOME"
export XDG_CONFIG_HOME="$ISOLATED_HOME/.config"
export XDG_CACHE_HOME="$ISOLATED_HOME/.cache"
export XDG_DATA_HOME="$ISOLATED_HOME/.local/share"
export XDG_STATE_HOME="$ISOLATED_HOME/.local/state"
export PI_CODING_AGENT_DIR="$ISOLATED_HOME/.pi/agent"
mkdir -p "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME" "$XDG_DATA_HOME" "$XDG_STATE_HOME" "$PI_CODING_AGENT_DIR"

require_dir() {
  if [ ! -d "$1" ]; then
    echo "ERROR: Missing expected build output directory: $1" >&2
    exit 1
  fi
}

require_file() {
  if [ ! -f "$1" ]; then
    echo "ERROR: Missing expected build output file: $1" >&2
    exit 1
  fi
}

check_json_file() {
  require_file "$1"
  if command -v node >/dev/null 2>&1; then
    node -e 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))' "$1"
  elif [ ! -s "$1" ]; then
    echo "ERROR: Empty JSON file: $1" >&2
    exit 1
  fi
}

echo "=== Verifying Built Channels & Catalogs ($REPO_ROOT) ==="
# Git-marketplace dist/<plugin>/<channel> outputs (Codex & Cursor portable targets share portable/)
require_file "$REPO_ROOT/dist/dockhand-gitops/portable/plugin.json"
require_file "$REPO_ROOT/dist/dockhand-gitops/claude/.claude-plugin/plugin.json"
require_file "$REPO_ROOT/dist/dockhand-gitops/cursor/.cursor-plugin/plugin.json"
require_file "$REPO_ROOT/dist/dockhand-gitops/antigravity/.antigravity-plugin/plugin.json"

require_file "$REPO_ROOT/dist/prompt-engineering/portable/plugin.json"
require_file "$REPO_ROOT/dist/prompt-engineering/claude/.claude-plugin/plugin.json"
require_file "$REPO_ROOT/dist/prompt-engineering/antigravity/.antigravity-plugin/plugin.json"

# npm out-npm/<plugin>/<target> outputs
for plugin in dockhand-gitops prompt-engineering; do
  require_dir "$REPO_ROOT/out-npm/$plugin/opencode.opencode.cli"
  require_file "$REPO_ROOT/out-npm/$plugin/opencode.opencode.cli/package.json"
  require_file "$REPO_ROOT/out-npm/$plugin/opencode.opencode.cli/opencode.json"
  require_file "$REPO_ROOT/out-npm/$plugin/opencode.opencode.cli/index.js"

  require_dir "$REPO_ROOT/out-npm/$plugin/earendil.pi.package"
  require_file "$REPO_ROOT/out-npm/$plugin/earendil.pi.package/package.json"
done

# Marketplace catalogs
for catalog in \
  "$REPO_ROOT/.github/plugin/marketplace.json" \
  "$REPO_ROOT/.claude-plugin/marketplace.json" \
  "$REPO_ROOT/.cursor-plugin/marketplace.json" \
  "$REPO_ROOT/.agents/plugins/marketplace.json" \
  "$REPO_ROOT/marketplaces/catalog.json"; do
  check_json_file "$catalog"
done
echo "Build layout and marketplace JSON checks PASSED."

echo ""
echo "=== CLI Versions ==="
if command -v copilot >/dev/null 2>&1; then
  copilot --version
else
  echo "copilot: not installed"
fi
if command -v claude >/dev/null 2>&1; then
  claude --version
else
  echo "claude: not installed"
fi
if command -v codex >/dev/null 2>&1; then
  codex --version
else
  echo "codex: not installed"
fi
if command -v opencode >/dev/null 2>&1; then
  opencode --version
else
  echo "opencode: not installed"
fi
if command -v pi >/dev/null 2>&1; then
  pi --version
else
  echo "pi: not installed"
fi
if command -v agy >/dev/null 2>&1; then
  echo "agy $(agy --version)"
else
  echo "agy: not mounted"
fi

if command -v copilot >/dev/null 2>&1; then
  echo ""
  echo "=== 1. GitHub Copilot CLI (dist/<plugin>/portable) ==="
  copilot plugin install "$REPO_ROOT/dist/dockhand-gitops/portable"
  copilot plugin install "$REPO_ROOT/dist/prompt-engineering/portable"
  COPILOT_LIST_OUT="$(copilot plugin list)"
  echo "$COPILOT_LIST_OUT"
  grep -q "dockhand-gitops" <<<"$COPILOT_LIST_OUT"
  grep -q "prompt-engineering" <<<"$COPILOT_LIST_OUT"
fi

if command -v claude >/dev/null 2>&1; then
  echo ""
  echo "=== 2. Claude Code CLI (dist/<plugin>/claude) ==="
  claude plugin validate "$REPO_ROOT/dist/dockhand-gitops/claude"
  claude plugin validate "$REPO_ROOT/dist/prompt-engineering/claude"
  echo "Claude Code plugin validation PASSED."
fi

if command -v agy >/dev/null 2>&1; then
  echo ""
  echo "=== 3. Antigravity CLI (dist/<plugin>/antigravity) ==="
  agy plugin validate "$REPO_ROOT/dist/dockhand-gitops/antigravity"
  agy plugin validate "$REPO_ROOT/dist/prompt-engineering/antigravity"
fi

if command -v opencode >/dev/null 2>&1; then
  echo ""
  echo "=== 4. OpenCode CLI v2 (out-npm/<plugin>/opencode.opencode.cli) ==="
  (
    cd "$REPO_ROOT/out-npm/dockhand-gitops/opencode.opencode.cli"
    DOCKHAND_MCP_URL="https://example.invalid/mcp" DOCKHAND_MCP_AUTH_TOKEN="test-token" \
      opencode --standalone debug config >/dev/null
  )
  (
    cd "$REPO_ROOT/out-npm/prompt-engineering/opencode.opencode.cli"
    opencode --standalone debug config >/dev/null
  )
  mkdir -p "$XDG_CONFIG_HOME/opencode"
  cat > "$XDG_CONFIG_HOME/opencode/opencode.jsonc" <<EOF
{
  "\$schema": "https://opencode.ai/config.json",
  "plugins": [
    "file://$REPO_ROOT/out-npm/dockhand-gitops/opencode.opencode.cli",
    "file://$REPO_ROOT/out-npm/prompt-engineering/opencode.opencode.cli"
  ]
}
EOF
  OPENCODE_PLUGIN_OUT="$(
    DOCKHAND_MCP_URL="https://example.invalid/mcp" DOCKHAND_MCP_AUTH_TOKEN="test-token" \
      opencode --standalone --print-logs --log-level warn plugin list 2>&1
  )"
  if grep -q "PluginModule.LoadError" <<<"$OPENCODE_PLUGIN_OUT"; then
    echo "ERROR: OpenCode plugin loading failed with PluginModule.LoadError:" >&2
    echo "$OPENCODE_PLUGIN_OUT" >&2
    exit 1
  fi
  echo "OpenCode plugin verification PASSED."
fi

if command -v pi >/dev/null 2>&1; then
  echo ""
  echo "=== 5. Pi CLI (out-npm/<plugin>/earendil.pi.package) ==="
  pi install "$REPO_ROOT/out-npm/dockhand-gitops/earendil.pi.package" </dev/null
  pi install "$REPO_ROOT/out-npm/prompt-engineering/earendil.pi.package" </dev/null
  PI_LIST_OUT="$(cd "$ISOLATED_HOME" && pi list </dev/null)"
  echo "$PI_LIST_OUT"
  grep -q "dockhand-gitops" <<<"$PI_LIST_OUT"
  grep -q "prompt-engineering" <<<"$PI_LIST_OUT"
  echo "Pi package verification PASSED."
fi

echo ""
echo "All available CLI checks PASSED."
