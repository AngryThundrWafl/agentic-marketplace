import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CursorIdeAdapter } from "./index.ts";
import { normalizePlugin } from "../../model/normalize.ts";
import {
  assertDeterministicEmission,
  createTempDirTracker,
  createTempPluginFixture,
  getTestRegistry,
  getTestValidators,
} from "../../../tests/helpers/test-utils.ts";

const PLUGIN_SCHEMA_URL = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const MCP_SCHEMA_URL = "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("anysphere.cursor.ide adapter", () => {
  it("emits cursor-native mcp.json with ${env:VAR}, ${CURSOR_PLUGIN_ROOT}, and rewrittenFeatures", async () => {
    const dir = createTempPluginFixture(temp, {
      prefix: "cursor-native-",
      name: "cursor-demo",
      version: "1.0.0",
      description: "Cursor demo",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "cursor-demo",
        version: "1.0.0",
        description: "Cursor demo",
      },
      skills: [{ name: "demo", frontmatterLines: ["name: demo", "description: Demo skill."] }],
      mcpSpecJson: {
        mcpServers: {
          remote: {
            type: "streamable-http",
            url: "${REMOTE_URL}",
            headers: { Authorization: "Bearer ${REMOTE_TOKEN}" },
          },
          local: {
            type: "stdio",
            command: "node",
            args: ["${PLUGIN_ROOT}/srv.js"],
          },
        },
      },
      metaJson: {
        targets: [{ id: "anysphere.cursor.ide", packageFormat: "cursor-native" }],
        components: [
          {
            id: "cursor-demo:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "anysphere.cursor.ide": "exact" },
          },
          {
            id: "cursor-demo:mcp-server:remote",
            source: "mcp.spec.json",
            optional: false,
            translations: { "anysphere.cursor.ide": "exact" },
          },
          {
            id: "cursor-demo:mcp-server:local",
            source: "mcp.spec.json",
            optional: false,
            translations: { "anysphere.cursor.ide": "exact" },
          },
        ],
      },
    });
    const outDir = temp.makeTempDir("cursor-native-out-");

    const adapter = new CursorIdeAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);
    await adapter.emit(plan, dir, outDir);

    const verifyRes = await adapter.verify(outDir);
    expect(verifyRes.errors).toEqual([]);
    expect(verifyRes.ok).toBe(true);

    expect(plan.rewrittenFeatures).toEqual([
      {
        componentId: "cursor-demo:mcp-server:*",
        feature: "pluginRootExpansion",
        from: "${PLUGIN_ROOT}",
        to: "${CURSOR_PLUGIN_ROOT}",
      },
    ]);

    const mcp = JSON.parse(fs.readFileSync(path.join(outDir, "mcp.json"), "utf8")) as {
      mcpServers: {
        remote: { url: string; headers: { Authorization: string } };
        local: { args: string[] };
      };
    };
    expect(mcp.mcpServers.remote.url).toBe("${env:REMOTE_URL}");
    expect(mcp.mcpServers.remote.headers.Authorization).toBe("Bearer ${env:REMOTE_TOKEN}");
    expect(mcp.mcpServers.local.args).toEqual(["${CURSOR_PLUGIN_ROOT}/srv.js"]);
    expect(fs.existsSync(path.join(outDir, ".cursor-plugin/plugin.json"))).toBe(true);
  });

  it("emits reproducible, verified Cursor outputs for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new CursorIdeAdapter("working-tree", validators);
    const outRoot1 = temp.makeTempDir("cursor-repo-out1-");
    const outRoot2 = temp.makeTempDir("cursor-repo-out2-");

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const { out1 } = await assertDeterministicEmission(adapter, pluginName, outRoot1, outRoot2);
      if (pluginName === "dockhand-gitops") {
        expect(fs.existsSync(path.join(out1, ".cursor-plugin/plugin.json"))).toBe(true);
        expect(fs.existsSync(path.join(out1, "mcp.json"))).toBe(true);
      } else {
        expect(fs.existsSync(path.join(out1, "plugin.json"))).toBe(true);
      }
    }
  });

  it("warns in customizePlan and throws in emit() when agent-plugins-1.0 uses ${PLUGIN_ROOT} or ${PLUGIN_DATA}", async () => {
    const adapter = new CursorIdeAdapter("working-tree", validators);

    for (const placeholder of ["${PLUGIN_ROOT}", "${PLUGIN_DATA}"]) {
      const dir = createTempPluginFixture(temp, {
        prefix: "cursor-portable-mcp-",
        name: "cursor-portable",
        version: "1.0.0",
        pluginJson: {
          $schema: PLUGIN_SCHEMA_URL,
          name: "cursor-portable",
          version: "1.0.0",
        },
        skills: [{ name: "demo", frontmatterLines: ["name: demo", "description: Demo skill."] }],
        mcpJson: {
          $schema: MCP_SCHEMA_URL,
          mcpServers: {
            local: {
              type: "stdio",
              command: "node",
              args: [`${placeholder}/srv.js`],
            },
          },
        },
        metaJson: {
          targets: [{ id: "anysphere.cursor.ide", packageFormat: "agent-plugins-1.0" }],
          components: [
            {
              id: "cursor-portable:skill:demo",
              source: "agent-plugin/skills/demo/SKILL.md",
              optional: false,
              translations: { "anysphere.cursor.ide": "exact" },
            },
            {
              id: "cursor-portable:mcp-server:local",
              source: "agent-plugin/mcp.json",
              optional: false,
              translations: { "anysphere.cursor.ide": "exact" },
            },
          ],
        },
      });
      const outDir = temp.makeTempDir("cursor-portable-out-");
      const plugin = normalizePlugin(dir, validators);
      const plan = adapter.plan(plugin, plugin.targets[0]!, registry);

      expect(plan.securityWarnings).toContain(
        "Cursor agent-plugins-1.0 mode does not expand ${PLUGIN_ROOT} or ${PLUGIN_DATA} in mcp.json; use cursor-native if needed.",
      );
      await expect(adapter.emit(plan, dir, outDir)).rejects.toThrow(
        /Cursor agent-plugins-1\.0 does not expand \$\{PLUGIN_ROOT\} or \$\{PLUGIN_DATA\} in mcp\.json/,
      );
    }
  });

  it("reports verifyTargetFiles errors for native and portable Cursor manifests and unrewritten ${PLUGIN_ROOT}", async () => {
    const adapter = new CursorIdeAdapter("working-tree", validators);

    // 1. Missing both .cursor-plugin/plugin.json and portable plugin.json
    const missingBoth = temp.makeTempDir("cursor-missing-both-");
    const missingBothRes = await adapter.verify(missingBoth, { requireReleaseMetadata: false });
    expect(missingBothRes.ok).toBe(false);
    expect(missingBothRes.errors).toContain("Missing .cursor-plugin/plugin.json or portable plugin.json");

    // 2. Malformed .cursor-plugin/plugin.json
    const malformedNative = temp.makeTempDir("cursor-malformed-native-");
    fs.mkdirSync(path.join(malformedNative, ".cursor-plugin"), { recursive: true });
    fs.writeFileSync(path.join(malformedNative, ".cursor-plugin/plugin.json"), "{bad");
    const malformedNativeRes = await adapter.verify(malformedNative, { requireReleaseMetadata: false });
    expect(malformedNativeRes.ok).toBe(false);
    expect(malformedNativeRes.errors.some((e) => e.includes("Invalid .cursor-plugin/plugin.json"))).toBe(true);

    // 3. .cursor-plugin/plugin.json missing required name
    const noNameNative = temp.makeTempDir("cursor-noname-native-");
    fs.mkdirSync(path.join(noNameNative, ".cursor-plugin"), { recursive: true });
    fs.writeFileSync(path.join(noNameNative, ".cursor-plugin/plugin.json"), JSON.stringify({ name: "" }));
    const noNameNativeRes = await adapter.verify(noNameNative, { requireReleaseMetadata: false });
    expect(noNameNativeRes.ok).toBe(false);
    expect(noNameNativeRes.errors).toContain(".cursor-plugin/plugin.json missing required name");

    // 4. Native mcp.json with unrewritten ${PLUGIN_ROOT}
    const unrewrittenMcp = temp.makeTempDir("cursor-unrewritten-mcp-");
    fs.mkdirSync(path.join(unrewrittenMcp, ".cursor-plugin"), { recursive: true });
    fs.writeFileSync(path.join(unrewrittenMcp, ".cursor-plugin/plugin.json"), JSON.stringify({ name: "demo" }));
    fs.writeFileSync(
      path.join(unrewrittenMcp, "mcp.json"),
      JSON.stringify({ mcpServers: { local: { type: "stdio", command: "${PLUGIN_ROOT}/bin" } } }),
    );
    const unrewrittenRes = await adapter.verify(unrewrittenMcp, { requireReleaseMetadata: false });
    expect(unrewrittenRes.ok).toBe(false);
    expect(unrewrittenRes.errors).toContain("Cursor native mcp.json must rewrite ${PLUGIN_ROOT} to ${CURSOR_PLUGIN_ROOT}");

    // 5. Schema-invalid portable plugin.json
    const invalidPortable = temp.makeTempDir("cursor-invalid-portable-");
    fs.writeFileSync(path.join(invalidPortable, "plugin.json"), JSON.stringify({ name: "demo" }));
    const invalidPortableRes = await adapter.verify(invalidPortable, { requireReleaseMetadata: false });
    expect(invalidPortableRes.ok).toBe(false);
    expect(invalidPortableRes.errors).toContain("Emitted plugin.json failed schema validation");

    // 6. Malformed portable plugin.json
    const malformedPortable = temp.makeTempDir("cursor-malformed-portable-");
    fs.writeFileSync(path.join(malformedPortable, "plugin.json"), "{bad");
    const malformedPortableRes = await adapter.verify(malformedPortable, { requireReleaseMetadata: false });
    expect(malformedPortableRes.ok).toBe(false);
    expect(malformedPortableRes.errors.some((e) => e.includes("Invalid plugin.json"))).toBe(true);
  });
});
