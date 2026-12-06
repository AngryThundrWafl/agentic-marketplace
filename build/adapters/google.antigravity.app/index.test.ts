import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AntigravityAppAdapter } from "./index.ts";
import { loadEffectiveMcpConfig } from "../../mcp/config.ts";
import { normalizePlugin } from "../../model/normalize.ts";
import {
  assertDeterministicEmission,
  createTempDirTracker,
  createTempPluginFixture,
  getTestRegistry,
  getTestValidators,
  REPO_ROOT,
} from "../../../tests/helpers/test-utils.ts";

const PLUGIN_SCHEMA_URL = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("google.antigravity.app adapter", () => {
  it("emits reproducible, verified google.antigravity.app native layout for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new AntigravityAppAdapter("working-tree", validators);
    const outRoot1 = temp.makeTempDir("phase6-agy-1-");
    const outRoot2 = temp.makeTempDir("phase6-agy-2-");

    const emittedByPlugin = new Map<string, string>();
    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const { out1 } = await assertDeterministicEmission(adapter, pluginName, outRoot1, outRoot2);
      emittedByPlugin.set(pluginName, out1);
      expect(fs.existsSync(path.join(out1, ".antigravity-plugin/plugin.json"))).toBe(true);
      expect(fs.existsSync(path.join(out1, "README.md"))).toBe(true);
      expect(fs.existsSync(path.join(out1, "LICENSE"))).toBe(true);
      expect(fs.existsSync(path.join(out1, "assets/logo.svg"))).toBe(true);
    }

    const dockhandOut = emittedByPlugin.get("dockhand-gitops")!;
    const dockhandManifest = JSON.parse(
      fs.readFileSync(path.join(dockhandOut, ".antigravity-plugin/plugin.json"), "utf8"),
    ) as {
      $schema: string;
      name: string;
      displayName: string;
      version: string;
      description: string;
      logo: string;
      author: { name: string };
      license: string;
      keywords: string[];
      suggestedPrompts: string[];
    };
    const dockhandSourceManifest = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "plugins/dockhand-gitops/agent-plugin/plugin.json"), "utf8"),
    ) as {
      name: string;
      version: string;
      description: string;
      author: { name: string };
      license: string;
      keywords: string[];
    };
    expect(dockhandManifest.$schema).toBe("https://antigravity.google/schemas/v1/plugin.json");
    expect(dockhandManifest.name).toBe(dockhandSourceManifest.name);
    expect(dockhandManifest.displayName).toBe("Dockhand GitOps");
    expect(dockhandManifest.version).toBe(dockhandSourceManifest.version);
    expect(dockhandManifest.description).toBe(dockhandSourceManifest.description);
    expect(dockhandManifest.logo).toBe("assets/logo.svg");
    expect(dockhandManifest.author).toEqual(dockhandSourceManifest.author);
    expect(dockhandManifest.license).toBe(dockhandSourceManifest.license);
    expect(dockhandManifest.keywords).toEqual(dockhandSourceManifest.keywords);
    expect(dockhandManifest.suggestedPrompts.length).toBeGreaterThan(0);

    const mcpConfigPath = path.join(dockhandOut, "mcp_config.json");
    expect(fs.existsSync(mcpConfigPath)).toBe(true);
    const agyMcp = JSON.parse(fs.readFileSync(mcpConfigPath, "utf8")) as {
      mcpServers: {
        dockhand: {
          serverUrl: string;
          headers: Record<string, string>;
          variables: Array<{ name: string; title: string; description?: string }>;
          enabledTools: string[];
          timeoutSeconds: number;
        };
      };
    };
    const dockhandEffectiveMcp = loadEffectiveMcpConfig(path.join(REPO_ROOT, "plugins/dockhand-gitops"));
    const dockhandSpecServer = dockhandEffectiveMcp?.mcpServers.dockhand;
    const expectedTools = dockhandSpecServer?.enabledTools ?? [];
    expect(expectedTools.length).toBeGreaterThan(0);

    expect(agyMcp.mcpServers.dockhand.serverUrl).toBe("${DOCKHAND_MCP_URL}");
    expect(agyMcp.mcpServers.dockhand.headers).toEqual({
      Authorization: "Bearer ${DOCKHAND_MCP_AUTH_TOKEN}",
    });
    expect(agyMcp.mcpServers.dockhand.variables).toEqual(dockhandSpecServer?.variables);
    expect(agyMcp.mcpServers.dockhand.enabledTools).toEqual(expectedTools);
    expect(agyMcp.mcpServers.dockhand.timeoutSeconds).toBe(60);

    const promptOut = emittedByPlugin.get("prompt-engineering")!;
    expect(
      fs.existsSync(path.join(promptOut, "skills/prompt-creator/references/pack/gemini/core.md")),
    ).toBe(true);
  });

  it("supports stdio MCP servers and preserves manifest overrides in overrides/google.antigravity.app/", async () => {
    const customManifest = JSON.stringify(
      {
        $schema: "https://antigravity.google/schemas/v1/plugin.json",
        name: "agy-override",
        displayName: "Custom Override Name",
      },
      null,
      2,
    );

    const dir = createTempPluginFixture(temp, {
      prefix: "agy-stdio-override-",
      name: "agy-demo",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "agy-demo",
        version: "1.0.0",
      },
      skills: [{ name: "demo", frontmatterLines: ["name: demo", "description: Demo skill."] }],
      mcpSpecJson: {
        mcpServers: {
          local: {
            type: "stdio",
            command: "node",
            args: ["./server.js", "--token=${API_TOKEN}"],
            env: { LOG_LEVEL: "debug" },
            cwd: "${PLUGIN_ROOT}",
          },
        },
      },
      metaJson: {
        targets: [{ id: "google.antigravity.app", packageFormat: "antigravity-native" }],
        components: [
          {
            id: "agy-demo:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "google.antigravity.app": "exact" },
          },
          {
            id: "agy-demo:mcp-server:local",
            source: "mcp.spec.json",
            optional: false,
            translations: { "google.antigravity.app": "exact" },
          },
          {
            id: "agy-demo:native-override:agy-manifest",
            source: "overrides/google.antigravity.app/.antigravity-plugin/plugin.json",
            optional: false,
            translations: { "google.antigravity.app": "exact" },
          },
        ],
      },
      extraFiles: {
        "overrides/google.antigravity.app/.antigravity-plugin/plugin.json": customManifest,
      },
    });
    const outDir = temp.makeTempDir("agy-stdio-out-");

    const adapter = new AntigravityAppAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);
    await adapter.emit(plan, dir, outDir);

    const verifyRes = await adapter.verify(outDir);
    expect(verifyRes.errors).toEqual([]);
    expect(verifyRes.ok).toBe(true);

    expect(fs.readFileSync(path.join(outDir, ".antigravity-plugin/plugin.json"), "utf8")).toBe(customManifest);

    const agyMcp = JSON.parse(fs.readFileSync(path.join(outDir, "mcp_config.json"), "utf8")) as {
      mcpServers: {
        local: {
          command: string;
          args: string[];
          env: Record<string, string>;
          cwd: string;
          variables: Array<{ name: string; title: string }>;
          serverUrl?: string;
        };
      };
    };
    expect(agyMcp.mcpServers.local.serverUrl).toBeUndefined();
    expect(agyMcp.mcpServers.local).toEqual({
      command: "node",
      args: ["./server.js", "--token=${API_TOKEN}"],
      env: { LOG_LEVEL: "debug" },
      cwd: "${PLUGIN_ROOT}",
      variables: [{ name: "API_TOKEN", title: "API_TOKEN" }],
    });
  });

  it("reports verifyTargetFiles errors for missing, malformed, and name-less .antigravity-plugin/plugin.json", async () => {
    const adapter = new AntigravityAppAdapter("working-tree", validators);

    const missingDir = temp.makeTempDir("agy-missing-");
    const missingRes = await adapter.verify(missingDir, { requireReleaseMetadata: false });
    expect(missingRes.ok).toBe(false);
    expect(missingRes.errors).toContain("Missing .antigravity-plugin/plugin.json");

    const malformedDir = temp.makeTempDir("agy-malformed-");
    fs.mkdirSync(path.join(malformedDir, ".antigravity-plugin"), { recursive: true });
    fs.writeFileSync(path.join(malformedDir, ".antigravity-plugin/plugin.json"), "{bad");
    const malformedRes = await adapter.verify(malformedDir, { requireReleaseMetadata: false });
    expect(malformedRes.ok).toBe(false);
    expect(malformedRes.errors.some((e) => e.includes("Invalid .antigravity-plugin/plugin.json"))).toBe(true);

    const noNameDir = temp.makeTempDir("agy-noname-");
    fs.mkdirSync(path.join(noNameDir, ".antigravity-plugin"), { recursive: true });
    fs.writeFileSync(path.join(noNameDir, ".antigravity-plugin/plugin.json"), JSON.stringify({ name: "" }));
    const noNameRes = await adapter.verify(noNameDir, { requireReleaseMetadata: false });
    expect(noNameRes.ok).toBe(false);
    expect(noNameRes.errors).toContain(".antigravity-plugin/plugin.json missing required name");
  });
});
