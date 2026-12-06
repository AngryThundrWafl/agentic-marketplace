import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CopilotCliAdapter } from "./index.ts";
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

describe("github.copilot.cli adapter", () => {
  it("emits reproducible, verified dist packages for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new CopilotCliAdapter("working-tree", validators);
    const outRoot1 = temp.makeTempDir("phase5-dist1-");
    const outRoot2 = temp.makeTempDir("phase5-dist2-");

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const { out1 } = await assertDeterministicEmission(adapter, pluginName, outRoot1, outRoot2);
      if (pluginName === "dockhand-gitops") {
        expect(fs.existsSync(path.join(out1, "mcp.json"))).toBe(false);
      }
    }
  });

  it("emits valid stdio and https:// MCP servers into portable mcp.json and filters unresolved URLs", async () => {
    const dir = createTempPluginFixture(temp, {
      prefix: "copilot-mcp-portable-",
      name: "copilot-mcp-demo",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "copilot-mcp-demo",
        version: "1.0.0",
      },
      skills: [{ name: "demo", frontmatterLines: ["name: demo", "description: Demo skill."] }],
      mcpSpecJson: {
        mcpServers: {
          local: {
            type: "stdio",
            command: "node",
            args: ["./server.js"],
            env: { LOG_LEVEL: "info" },
            cwd: "${PLUGIN_ROOT}",
          },
          "remote-https": {
            type: "streamable-http",
            url: "https://mcp.example.com/mcp",
            headers: { "X-Client": "copilot" },
          },
          "filtered-env-url": {
            type: "streamable-http",
            url: "${REMOTE_MCP_URL}",
          },
        },
      },
      metaJson: {
        targets: [{ id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" }],
        components: [
          {
            id: "copilot-mcp-demo:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "github.copilot.cli": "exact" },
          },
          {
            id: "copilot-mcp-demo:mcp-server:local",
            source: "mcp.spec.json",
            optional: false,
            translations: { "github.copilot.cli": "exact" },
          },
          {
            id: "copilot-mcp-demo:mcp-server:remote-https",
            source: "mcp.spec.json",
            optional: false,
            translations: { "github.copilot.cli": "exact" },
          },
          {
            id: "copilot-mcp-demo:mcp-server:filtered-env-url",
            source: "mcp.spec.json",
            optional: true,
            translations: { "github.copilot.cli": "exact" },
          },
        ],
      },
    });
    const outDir = temp.makeTempDir("copilot-mcp-out-");

    const adapter = new CopilotCliAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);
    await adapter.emit(plan, dir, outDir);

    const verifyRes = await adapter.verify(outDir);
    expect(verifyRes.errors).toEqual([]);
    expect(verifyRes.ok).toBe(true);

    const mcp = JSON.parse(fs.readFileSync(path.join(outDir, "mcp.json"), "utf8")) as {
      $schema: string;
      mcpServers: Record<string, unknown>;
    };
    expect(mcp.$schema).toBe("https://agent-plugins.org/schemas/1.0.0/mcp.schema.json");
    expect(mcp.mcpServers.local).toEqual({
      type: "stdio",
      command: "node",
      args: ["./server.js"],
      env: { LOG_LEVEL: "info" },
      cwd: "${PLUGIN_ROOT}",
    });
    expect(mcp.mcpServers["remote-https"]).toEqual({
      type: "streamable-http",
      url: "https://mcp.example.com/mcp",
      headers: { "X-Client": "copilot" },
    });
    expect("filtered-env-url" in mcp.mcpServers).toBe(false);
  });

  it("prefers mcp.spec.json over a copied agent-plugin/mcp.json when both exist", async () => {
    const dir = createTempPluginFixture(temp, {
      prefix: "copilot-mcp-precedence-",
      name: "copilot-mcp-precedence",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "copilot-mcp-precedence",
        version: "1.0.0",
      },
      skills: [{ name: "demo", frontmatterLines: ["name: demo", "description: Demo skill."] }],
      mcpJson: {
        $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
        mcpServers: {
          "portable-only": {
            type: "stdio",
            command: "node",
            args: ["./legacy.js"],
          },
        },
      },
      mcpSpecJson: {
        mcpServers: {
          "spec-server": {
            type: "streamable-http",
            url: "https://mcp.example.com/mcp",
          },
        },
      },
      metaJson: {
        targets: [{ id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" }],
        components: [
          {
            id: "copilot-mcp-precedence:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "github.copilot.cli": "exact" },
          },
          {
            id: "copilot-mcp-precedence:mcp-server:spec-server",
            source: "mcp.spec.json",
            optional: false,
            translations: { "github.copilot.cli": "exact" },
          },
        ],
      },
    });
    const outDir = temp.makeTempDir("copilot-mcp-precedence-out-");

    const adapter = new CopilotCliAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);
    await adapter.emit(plan, dir, outDir);

    const verifyRes = await adapter.verify(outDir);
    expect(verifyRes.errors).toEqual([]);
    expect(verifyRes.ok).toBe(true);

    const mcp = JSON.parse(fs.readFileSync(path.join(outDir, "mcp.json"), "utf8")) as {
      mcpServers: Record<string, unknown>;
    };
    expect("spec-server" in mcp.mcpServers).toBe(true);
    expect("portable-only" in mcp.mcpServers).toBe(false);
  });

  it("reports verifyTargetFiles errors for missing, malformed, and schema-invalid plugin.json", async () => {
    const adapter = new CopilotCliAdapter("working-tree", validators);

    const missingDir = temp.makeTempDir("copilot-missing-pj-");
    const missingRes = await adapter.verify(missingDir, { requireReleaseMetadata: false });
    expect(missingRes.ok).toBe(false);
    expect(missingRes.errors).toContain("Missing plugin.json in emitted output");

    const malformedDir = temp.makeTempDir("copilot-malformed-pj-");
    fs.writeFileSync(path.join(malformedDir, "plugin.json"), "{bad-json");
    const malformedRes = await adapter.verify(malformedDir, { requireReleaseMetadata: false });
    expect(malformedRes.ok).toBe(false);
    expect(malformedRes.errors.some((e) => e.includes("Invalid plugin.json"))).toBe(true);

    const invalidSchemaDir = temp.makeTempDir("copilot-invalid-pj-");
    fs.writeFileSync(path.join(invalidSchemaDir, "plugin.json"), JSON.stringify({ name: "demo" }));
    const invalidRes = await adapter.verify(invalidSchemaDir, { requireReleaseMetadata: false });
    expect(invalidRes.ok).toBe(false);
    expect(invalidRes.errors).toContain("Emitted plugin.json failed schema validation");
  });
});
