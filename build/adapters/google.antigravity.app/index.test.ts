import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AntigravityAppAdapter } from "./index.ts";
import { normalizePlugin } from "../../model/normalize.ts";
import {
  createTempDirTracker,
  getTestRegistry,
  getTestValidators,
  REPO_ROOT,
} from "../../../tests/helpers/test-utils.ts";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("google.antigravity.app adapter", () => {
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
      expect(fs.existsSync(path.join(outDir, "README.md"))).toBe(true);
      expect(fs.existsSync(path.join(outDir, "LICENSE"))).toBe(true);
      expect(fs.existsSync(path.join(outDir, "assets/logo.svg"))).toBe(true);
    }

    expect(fs.existsSync(path.join(outRoot, "dockhand-gitops/google.antigravity.app/mcp_config.json"))).toBe(true);
    const agyMcp = JSON.parse(
      fs.readFileSync(path.join(outRoot, "dockhand-gitops/google.antigravity.app/mcp_config.json"), "utf8"),
    ) as {
      mcpServers: { dockhand: { serverUrl: string; enabledTools: string[]; timeoutSeconds: number } };
    };
    expect(agyMcp.mcpServers.dockhand.serverUrl).toBe("${DOCKHAND_MCP_URL}");
    expect(agyMcp.mcpServers.dockhand.enabledTools).toHaveLength(38);
    expect(agyMcp.mcpServers.dockhand.timeoutSeconds).toBe(60);
    expect(
      fs.existsSync(
        path.join(
          outRoot,
          "prompt-engineering/google.antigravity.app/skills/prompt-creator/references/pack/gemini/core.md",
        ),
      ),
    ).toBe(true);
  });
});
