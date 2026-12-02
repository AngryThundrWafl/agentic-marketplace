import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ClaudeCodeCliAdapter } from "./index.ts";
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

describe("anthropic.claude-code.cli adapter", () => {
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

  it("emits canonical hooks and agents into Claude Code root in an isolated temp fixture", async () => {
    const dir = temp.makeTempDir("phase8-hooks-");
    const outDir = temp.makeTempDir("phase8-out-");

    fs.mkdirSync(path.join(dir, "agent-plugin/skills/hello"), { recursive: true });
    fs.mkdirSync(path.join(dir, "canonical/hooks"), { recursive: true });
    fs.mkdirSync(path.join(dir, "canonical/agents"), { recursive: true });

    fs.writeFileSync(
      path.join(dir, "agent-plugin/plugin.json"),
      JSON.stringify({
        $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
        name: "hooked-plugin",
        version: "1.0.0",
      }),
    );
    fs.writeFileSync(
      path.join(dir, "agent-plugin/skills/hello/SKILL.md"),
      "---\nname: hello\ndescription: Hello skill.\n---\n\n# Hello\n",
    );
    fs.writeFileSync(path.join(dir, "canonical/hooks/hooks.json"), JSON.stringify({ hooks: [] }));
    fs.writeFileSync(path.join(dir, "canonical/agents/reviewer.md"), "# Reviewer Agent\n");
    fs.writeFileSync(
      path.join(dir, "meta.json"),
      JSON.stringify({
        targets: [{ id: "anthropic.claude-code.cli", packageFormat: "claude-native" }],
        components: [
          {
            id: "hooked-plugin:skill:hello",
            source: "agent-plugin/skills/hello/SKILL.md",
            optional: false,
            translations: { "anthropic.claude-code.cli": "exact" },
          },
          {
            id: "hooked-plugin:hook:hooks",
            source: "canonical/hooks/hooks.json",
            optional: false,
            translations: { "anthropic.claude-code.cli": "equivalent" },
          },
          {
            id: "hooked-plugin:agent:reviewer",
            source: "canonical/agents/reviewer.md",
            optional: false,
            translations: { "anthropic.claude-code.cli": "equivalent" },
          },
        ],
      }),
    );

    const plugin = normalizePlugin(dir, validators);
    const adapter = new ClaudeCodeCliAdapter("working-tree", validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry, {
      "hooked-plugin:hook:hooks": "build/adapters/anthropic.claude-code.cli/index.test.ts",
      "hooked-plugin:agent:reviewer": "build/adapters/anthropic.claude-code.cli/index.test.ts",
    });

    await adapter.emit(plan, dir, outDir);
    const verifyRes = await adapter.verify(outDir);
    expect(verifyRes.ok).toBe(true);
    expect(fs.existsSync(path.join(outDir, "hooks/hooks.json"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "agents/reviewer.md"))).toBe(true);
  });

  it("emits overrides/anthropic.claude-code.cli/ files into the Claude Code output root", async () => {
    const dir = temp.makeTempDir("phase8-claude-override-");
    const outDir = temp.makeTempDir("phase8-claude-override-out-");

    fs.mkdirSync(path.join(dir, "agent-plugin/skills/hello"), { recursive: true });
    fs.mkdirSync(path.join(dir, "overrides/anthropic.claude-code.cli"), { recursive: true });

    fs.writeFileSync(
      path.join(dir, "agent-plugin/plugin.json"),
      JSON.stringify({
        $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
        name: "override-plugin",
        version: "1.0.0",
      }),
    );
    fs.writeFileSync(
      path.join(dir, "agent-plugin/skills/hello/SKILL.md"),
      "---\nname: hello\ndescription: Hello skill.\n---\n\n# Hello\n",
    );
    const overrideMcp = JSON.stringify({ mcpServers: { demo: { type: "http", url: "${DEMO_URL}" } } }, null, 2);
    fs.writeFileSync(path.join(dir, "overrides/anthropic.claude-code.cli/.mcp.json"), overrideMcp);
    fs.writeFileSync(
      path.join(dir, "meta.json"),
      JSON.stringify({
        targets: [{ id: "anthropic.claude-code.cli", packageFormat: "claude-native" }],
        components: [
          {
            id: "override-plugin:skill:hello",
            source: "agent-plugin/skills/hello/SKILL.md",
            optional: false,
            translations: { "anthropic.claude-code.cli": "exact" },
          },
          {
            id: "override-plugin:native-override:claude-mcp",
            source: "overrides/anthropic.claude-code.cli/.mcp.json",
            optional: false,
            translations: { "anthropic.claude-code.cli": "exact" },
          },
        ],
      }),
    );

    const plugin = normalizePlugin(dir, validators);
    const adapter = new ClaudeCodeCliAdapter("working-tree", validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);

    await adapter.emit(plan, dir, outDir);
    const verifyRes = await adapter.verify(outDir);
    expect(verifyRes.errors).toEqual([]);
    expect(verifyRes.ok).toBe(true);
    expect(fs.existsSync(path.join(outDir, ".mcp.json"))).toBe(true);
    expect(fs.readFileSync(path.join(outDir, ".mcp.json"), "utf8")).toBe(overrideMcp);
  });
});
