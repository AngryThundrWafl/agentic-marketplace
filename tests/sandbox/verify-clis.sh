#!/usr/bin/env bash
set -euo pipefail

ISOLATED_HOME="$(mktemp -d)"
trap 'rm -rf "$ISOLATED_HOME"' EXIT
export HOME="$ISOLATED_HOME"
export XDG_CONFIG_HOME="$ISOLATED_HOME/.config"
export XDG_CACHE_HOME="$ISOLATED_HOME/.cache"
export XDG_DATA_HOME="$ISOLATED_HOME/.local/share"
export PI_CODING_AGENT_DIR="$ISOLATED_HOME/.pi/agent"
mkdir -p "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME" "$XDG_DATA_HOME" "$PI_CODING_AGENT_DIR"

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

if command -v copilot >/dev/null 2>&1 && [ -d /workspace/dist/dockhand-gitops/github.copilot.cli ] && [ -d /workspace/dist/prompt-engineering/github.copilot.cli ]; then
  echo ""
  echo "=== 1. GitHub Copilot CLI (dist/<plugin>/github.copilot.cli) ==="
  copilot plugin install /workspace/dist/dockhand-gitops/github.copilot.cli
  copilot plugin install /workspace/dist/prompt-engineering/github.copilot.cli
  copilot plugin list
fi

if command -v claude >/dev/null 2>&1 && [ -d /workspace/dist/dockhand-gitops/anthropic.claude-code.cli ] && [ -d /workspace/dist/prompt-engineering/anthropic.claude-code.cli ]; then
  echo ""
  echo "=== 2. Claude Code CLI (dist/<plugin>/anthropic.claude-code.cli) ==="
  claude plugin validate /workspace/dist/dockhand-gitops/anthropic.claude-code.cli
  claude plugin validate /workspace/dist/prompt-engineering/anthropic.claude-code.cli
  echo "Claude Code plugin validation PASSED."
fi

if command -v agy >/dev/null 2>&1 && [ -d /workspace/dist/dockhand-gitops/google.antigravity.app ] && [ -d /workspace/dist/prompt-engineering/google.antigravity.app ]; then
  echo ""
  echo "=== 3. Antigravity CLI (dist/<plugin>/google.antigravity.app) ==="
  agy plugin validate /workspace/dist/dockhand-gitops/google.antigravity.app
  agy plugin validate /workspace/dist/prompt-engineering/google.antigravity.app
fi

if command -v opencode >/dev/null 2>&1 && [ -d /workspace/dist/dockhand-gitops/opencode.opencode.cli ] && [ -d /workspace/dist/prompt-engineering/opencode.opencode.cli ]; then
  echo ""
  echo "=== 4. OpenCode CLI (dist/<plugin>/opencode.opencode.cli) ==="
  (
    cd /workspace/dist/dockhand-gitops/opencode.opencode.cli
    DOCKHAND_MCP_URL="https://example.invalid/mcp" DOCKHAND_MCP_AUTH_TOKEN="test-token" \
      opencode debug config >/dev/null
  )
  (
    cd /workspace/dist/prompt-engineering/opencode.opencode.cli
    opencode debug config >/dev/null
  )
  echo "OpenCode plugin verification PASSED."
fi

if command -v pi >/dev/null 2>&1 && [ -d /workspace/dist/dockhand-gitops/earendil.pi.package ] && [ -d /workspace/dist/prompt-engineering/earendil.pi.package ]; then
  echo ""
  echo "=== 5. Pi CLI (dist/<plugin>/earendil.pi.package) ==="
  pi install /workspace/dist/dockhand-gitops/earendil.pi.package
  pi install /workspace/dist/prompt-engineering/earendil.pi.package
  pi list
  echo "Pi package verification PASSED."
fi

echo ""
echo "All available CLI checks PASSED."
