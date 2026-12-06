import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ClaudeCodeCliAdapter } from "./index.ts";
import { normalizePlugin } from "../../model/normalize.ts";
import {
  assertDeterministicEmission,
  createTempDirTracker,
  createTempPluginFixture,
  getTestRegistry,
  getTestValidators,
} from "../../../tests/helpers/test-utils.ts";

const PLUGIN_SCHEMA_URL = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("anthropic.claude-code.cli adapter", () => {
  it("emits reproducible, verified anthropic.claude-code.cli native layout for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new ClaudeCodeCliAdapter("working-tree", validators);
    const outRoot1 = temp.makeTempDir("phase6-claude-1-");
    const outRoot2 = temp.makeTempDir("phase6-claude-2-");

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const { out1 } = await assertDeterministicEmission(adapter, pluginName, outRoot1, outRoot2);
      expect(fs.existsSync(path.join(out1, ".claude-plugin/plugin.json"))).toBe(true);
      expect(fs.existsSync(path.join(out1, "skills"))).toBe(true);
      if (pluginName === "dockhand-gitops") {
        expect(fs.existsSync(path.join(out1, ".mcp.json"))).toBe(true);
      }
    }
  });

  it("emits canonical hooks, agents, commands, and rules into Claude Code root", async () => {
    const dir = createTempPluginFixture(temp, {
      prefix: "phase8-claude-canonical-",
      name: "hooked-plugin",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "hooked-plugin",
        version: "1.0.0",
      },
      skills: [{ name: "hello", frontmatterLines: ["name: hello", "description: Hello skill."] }],
      metaJson: {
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
          {
            id: "hooked-plugin:command:deploy",
            source: "canonical/commands/deploy.md",
            optional: false,
            translations: { "anthropic.claude-code.cli": "equivalent" },
          },
          {
            id: "hooked-plugin:rule:safety",
            source: "canonical/rules/safety.md",
            optional: false,
            translations: { "anthropic.claude-code.cli": "equivalent" },
          },
        ],
      },
      extraFiles: {
        "canonical/hooks/hooks.json": JSON.stringify({ hooks: [] }),
        "canonical/agents/reviewer.md": "# Reviewer Agent\n",
        "canonical/commands/deploy.md": "# Deploy Command\n",
        "canonical/rules/safety.md": "# Safety Rule\n",
      },
    });
    const outDir = temp.makeTempDir("phase8-out-");

    const plugin = normalizePlugin(dir, validators);
    const adapter = new ClaudeCodeCliAdapter("working-tree", validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry, {
      "hooked-plugin:hook:hooks": "build/adapters/anthropic.claude-code.cli/index.test.ts",
      "hooked-plugin:agent:reviewer": "build/adapters/anthropic.claude-code.cli/index.test.ts",
      "hooked-plugin:command:deploy": "build/adapters/anthropic.claude-code.cli/index.test.ts",
      "hooked-plugin:rule:safety": "build/adapters/anthropic.claude-code.cli/index.test.ts",
    });

    await adapter.emit(plan, dir, outDir);
    const verifyRes = await adapter.verify(outDir);
    expect(verifyRes.errors).toEqual([]);
    expect(verifyRes.ok).toBe(true);
    expect(fs.existsSync(path.join(outDir, "hooks/hooks.json"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "agents/reviewer.md"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "commands/deploy.md"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "rules/safety.md"))).toBe(true);
  });

  it("lets overrides/anthropic.claude-code.cli/.mcp.json win over mcp.spec.json", async () => {
    const overrideMcp = JSON.stringify({ mcpServers: { demo: { type: "http", url: "${OVERRIDE_URL}" } } }, null, 2);
    const dir = createTempPluginFixture(temp, {
      prefix: "phase8-claude-override-",
      name: "override-plugin",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "override-plugin",
        version: "1.0.0",
      },
      skills: [{ name: "hello", frontmatterLines: ["name: hello", "description: Hello skill."] }],
      mcpSpecJson: {
        mcpServers: {
          spec: { type: "streamable-http", url: "${SPEC_URL}" },
        },
      },
      metaJson: {
        targets: [{ id: "anthropic.claude-code.cli", packageFormat: "claude-native" }],
        components: [
          {
            id: "override-plugin:skill:hello",
            source: "agent-plugin/skills/hello/SKILL.md",
            optional: false,
            translations: { "anthropic.claude-code.cli": "exact" },
          },
          {
            id: "override-plugin:mcp-server:spec",
            source: "mcp.spec.json",
            optional: true,
            translations: { "anthropic.claude-code.cli": "exact" },
          },
          {
            id: "override-plugin:native-override:claude-mcp",
            source: "overrides/anthropic.claude-code.cli/.mcp.json",
            optional: false,
            translations: { "anthropic.claude-code.cli": "exact" },
          },
        ],
      },
      extraFiles: {
        "overrides/anthropic.claude-code.cli/.mcp.json": overrideMcp,
      },
    });
    const outDir = temp.makeTempDir("phase8-claude-override-out-");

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

  it("rejects components nested inside .claude-plugin/ and missing or malformed manifests in verify()", async () => {
    const adapter = new ClaudeCodeCliAdapter("working-tree", validators);

    // 1. Missing .claude-plugin/plugin.json
    const missingDir = temp.makeTempDir("claude-missing-manifest-");
    const missingRes = await adapter.verify(missingDir, { requireReleaseMetadata: false });
    expect(missingRes.ok).toBe(false);
    expect(missingRes.errors).toContain("Missing .claude-plugin/plugin.json");

    // 2. Malformed .claude-plugin/plugin.json
    const malformedDir = temp.makeTempDir("claude-malformed-manifest-");
    fs.mkdirSync(path.join(malformedDir, ".claude-plugin"), { recursive: true });
    fs.writeFileSync(path.join(malformedDir, ".claude-plugin/plugin.json"), "{bad-json");
    const malformedRes = await adapter.verify(malformedDir, { requireReleaseMetadata: false });
    expect(malformedRes.ok).toBe(false);
    expect(malformedRes.errors.some((e) => e.includes("Invalid .claude-plugin/plugin.json"))).toBe(true);

    // 3. Missing/empty name in .claude-plugin/plugin.json
    const noNameDir = temp.makeTempDir("claude-noname-manifest-");
    fs.mkdirSync(path.join(noNameDir, ".claude-plugin"), { recursive: true });
    fs.writeFileSync(path.join(noNameDir, ".claude-plugin/plugin.json"), JSON.stringify({ name: "" }));
    const noNameRes = await adapter.verify(noNameDir, { requireReleaseMetadata: false });
    expect(noNameRes.ok).toBe(false);
    expect(noNameRes.errors).toContain(".claude-plugin/plugin.json missing required name");

    // 4. Forbidden directories inside .claude-plugin/{skills,commands,agents,hooks}
    for (const forbidden of ["skills", "commands", "agents", "hooks"]) {
      const nestedDir = temp.makeTempDir(`claude-nested-${forbidden}-`);
      fs.mkdirSync(path.join(nestedDir, ".claude-plugin", forbidden), { recursive: true });
      fs.writeFileSync(path.join(nestedDir, ".claude-plugin/plugin.json"), JSON.stringify({ name: "demo" }));
      const nestedRes = await adapter.verify(nestedDir, { requireReleaseMetadata: false });
      expect(nestedRes.ok).toBe(false);
      expect(nestedRes.errors).toContain(
        `Component directory "${forbidden}/" must be at emitted root, not inside .claude-plugin/`,
      );
    }
  });
});
