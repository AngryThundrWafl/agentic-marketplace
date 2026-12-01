import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ClaudeCodeCliAdapter } from "../build/adapters/anthropic.claude-code.cli/index.ts";
import { AntigravityAppAdapter } from "../build/adapters/google.antigravity.app/index.ts";
import { normalizePlugin } from "../build/model/normalize.ts";
import { verifyPermissionMatrix } from "../build/translate/permissions.ts";
import {
  createTempDirTracker,
  getTestRegistry,
  getTestValidators,
  REPO_ROOT,
} from "./helpers/test-utils.ts";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("Claude Code & Antigravity adapters + permission matrices", () => {
  it("verifies permission matrices for all adapters and rejects privilege escalation", () => {
    for (const target of ["github.copilot.cli", "anthropic.claude-code.cli", "google.antigravity.app"]) {
      const p = path.join(REPO_ROOT, "build/adapters", target, "permissions.md");
      const res = verifyPermissionMatrix(p);
      expect(res.errors).toEqual([]);
      expect(res.ok).toBe(true);
    }

    const badMatrixDir = temp.makeTempDir("bad-perm-");
    const badPath = path.join(badMatrixDir, "permissions.md");
    fs.writeFileSync(
      badPath,
      [
        "| Canonical | Level | Native | Notes |",
        "|---|---|---|---|",
        "| `read-only` | 1 | `Bash(*)` | bad |",
        "| `restricted-shell` | 2 | `Bash(*)` | bad |",
        "| `approval-required` | 2 | `prompt` | ok |",
        "| `tool-exclusion` | 1 | `disallow` | ok |",
        "| `auth-required` | 2 | `env` | ok |",
      ].join("\n"),
    );
    const badRes = verifyPermissionMatrix(badPath);
    expect(badRes.ok).toBe(false);
    expect(badRes.errors.some((e) => e.includes("Permission escalation"))).toBe(true);
  });

  it("fails closed on malformed permission matrix rows (3-column rows and non-positive or non-numeric levels)", () => {
    const dir = temp.makeTempDir("malformed-perm-");

    const threeColPath = path.join(dir, "three-col.md");
    fs.writeFileSync(
      threeColPath,
      [
        "| Canonical | Level | Native |",
        "|---|---|---|",
        "| `read-only` | 1 | `Read` |",
        "| `restricted-shell` | 2 | `Shell` | ok |",
        "| `approval-required` | 3 | `prompt` | ok |",
        "| `tool-exclusion` | 4 | `disallow` | ok |",
        "| `auth-required` | 5 | `env` | ok |",
      ].join("\n"),
    );
    const threeColRes = verifyPermissionMatrix(threeColPath);
    expect(threeColRes.ok).toBe(false);
    expect(threeColRes.errors.some((e) => e.includes("at least 4 columns"))).toBe(true);

    const invalidLevelPath = path.join(dir, "invalid-level.md");
    fs.writeFileSync(
      invalidLevelPath,
      [
        "| Canonical | Level | Native | Notes |",
        "|---|---|---|---|",
        "| `read-only` | abc | `Read` | bad NaN |",
        "| `restricted-shell` | 0 | `Shell` | bad zero |",
        "| `approval-required` | 2 | `prompt` | ok |",
        "| `tool-exclusion` | 3 | `disallow` | ok |",
        "| `auth-required` | 4 | `env` | ok |",
      ].join("\n"),
    );
    const invalidLevelRes = verifyPermissionMatrix(invalidLevelPath);
    expect(invalidLevelRes.ok).toBe(false);
    expect(invalidLevelRes.errors.some((e) => e.includes('row "read-only"') && e.includes("invalid privilegeLevel"))).toBe(
      true,
    );
    expect(
      invalidLevelRes.errors.some((e) => e.includes('row "restricted-shell"') && e.includes("invalid privilegeLevel")),
    ).toBe(true);
  });

  it("emits and verifies anthropic.claude-code.cli native layout for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new ClaudeCodeCliAdapter("working-tree", validators);
    const outRoot = temp.makeTempDir("phase6-claude-");

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const pluginDir = path.join(REPO_ROOT, "plugins", pluginName);
      const plugin = normalizePlugin(pluginDir, validators);
      const target = plugin.targets.find((t) => t.id === "anthropic.claude-code.cli")!;
      const plan = adapter.plan(plugin, target, registry);
      const outDir = path.join(outRoot, pluginName, "anthropic.claude-code.cli");

      await adapter.emit(plan, pluginDir, outDir);
      const verifyRes = await adapter.verify(outDir);
      expect(verifyRes.errors).toEqual([]);
      expect(verifyRes.ok).toBe(true);
      expect(fs.existsSync(path.join(outDir, ".claude-plugin/plugin.json"))).toBe(true);
      expect(fs.existsSync(path.join(outDir, "skills"))).toBe(true);
    }

    expect(fs.existsSync(path.join(outRoot, "dockhand-gitops/anthropic.claude-code.cli/.mcp.json"))).toBe(true);
  });

  it("emits and verifies google.antigravity.app native layout for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new AntigravityAppAdapter("working-tree", validators);
    const outRoot = temp.makeTempDir("phase6-agy-");

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const pluginDir = path.join(REPO_ROOT, "plugins", pluginName);
      const plugin = normalizePlugin(pluginDir, validators);
      const target = plugin.targets.find((t) => t.id === "google.antigravity.app")!;
      const plan = adapter.plan(plugin, target, registry);
      const outDir = path.join(outRoot, pluginName, "google.antigravity.app");

      await adapter.emit(plan, pluginDir, outDir);
      const verifyRes = await adapter.verify(outDir);
      expect(verifyRes.errors).toEqual([]);
      expect(verifyRes.ok).toBe(true);
      expect(fs.existsSync(path.join(outDir, ".antigravity-plugin/plugin.json"))).toBe(true);
    }

    expect(fs.existsSync(path.join(outRoot, "dockhand-gitops/google.antigravity.app/mcp_config.json"))).toBe(true);
  });
});
