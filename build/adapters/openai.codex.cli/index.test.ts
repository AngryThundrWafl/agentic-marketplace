import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CodexCliAdapter } from "./index.ts";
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

describe("openai.codex.cli adapter", () => {
  it("emits reproducible, verified Codex packages for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new CodexCliAdapter("working-tree", validators);
    const outRoot1 = temp.makeTempDir("codex-repo-1-");
    const outRoot2 = temp.makeTempDir("codex-repo-2-");

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const { out1 } = await assertDeterministicEmission(adapter, pluginName, outRoot1, outRoot2);
      expect(fs.existsSync(path.join(out1, "plugin.json"))).toBe(true);
      if (pluginName === "dockhand-gitops") {
        expect(fs.existsSync(path.join(out1, "mcp.json"))).toBe(false);
      }
    }
  });

  it("emits and verifies agent-plugins-1.0 and codex-native packages with overrides and stdio MCP", async () => {
    const dir = createTempPluginFixture(temp, {
      prefix: "codex-src-",
      name: "codex-demo",
      version: "1.0.0",
      description: "Codex demo",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "codex-demo",
        version: "1.0.0",
        description: "Codex demo",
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
            args: ["./srv.js"],
            env: { MODE: "native" },
            cwd: "${PLUGIN_ROOT}",
          },
        },
      },
      metaJson: {
        targets: [
          { id: "openai.codex.cli", packageFormat: "agent-plugins-1.0" },
          { id: "openai.codex.cli", packageFormat: "codex-native" },
        ],
        components: [
          {
            id: "codex-demo:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "openai.codex.cli": "exact" },
          },
          {
            id: "codex-demo:mcp-server:remote",
            source: "mcp.spec.json",
            optional: true,
            translations: { "openai.codex.cli": "exact" },
          },
          {
            id: "codex-demo:mcp-server:local",
            source: "mcp.spec.json",
            optional: true,
            translations: { "openai.codex.cli": "exact" },
          },
          {
            id: "codex-demo:native-override:codex-note",
            source: "overrides/openai.codex.cli/codex-note.txt",
            optional: true,
            translations: { "openai.codex.cli": "exact" },
          },
        ],
      },
      extraFiles: {
        "overrides/openai.codex.cli/codex-note.txt": "native-only override\n",
      },
    });
    const outPortable = temp.makeTempDir("codex-portable-");
    const outNative = temp.makeTempDir("codex-native-");

    const adapter = new CodexCliAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);

    await adapter.emit(adapter.plan(plugin, plugin.targets[0]!, registry), dir, outPortable);
    const portableVerify = await adapter.verify(outPortable);
    expect(portableVerify.errors).toEqual([]);
    expect(portableVerify.ok).toBe(true);
    expect(fs.existsSync(path.join(outPortable, "plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(outPortable, "codex-note.txt"))).toBe(false);
    // Portable mode emits stdio/https servers when present; check remote ${REMOTE_URL} was filtered out
    const portableMcp = JSON.parse(fs.readFileSync(path.join(outPortable, "mcp.json"), "utf8")) as {
      mcpServers: Record<string, unknown>;
    };
    expect("remote" in portableMcp.mcpServers).toBe(false);
    expect(portableMcp.mcpServers.local).toEqual({
      type: "stdio",
      command: "node",
      args: ["./srv.js"],
      env: { MODE: "native" },
      cwd: "${PLUGIN_ROOT}",
    });

    await adapter.emit(adapter.plan(plugin, plugin.targets[1]!, registry), dir, outNative);
    const nativeVerify = await adapter.verify(outNative);
    expect(nativeVerify.errors).toEqual([]);
    expect(nativeVerify.ok).toBe(true);
    expect(fs.existsSync(path.join(outNative, ".codex-plugin/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(outNative, ".mcp.json"))).toBe(true);
    expect(fs.readFileSync(path.join(outNative, "codex-note.txt"), "utf8")).toBe("native-only override\n");
    const codexMcp = JSON.parse(fs.readFileSync(path.join(outNative, ".mcp.json"), "utf8")) as {
      mcpServers: {
        remote: { type: string; url: string; headers: { Authorization: string } };
        local: { type: string; command: string; args: string[]; env: Record<string, string>; cwd: string };
      };
    };
    expect(codexMcp.mcpServers.remote).toEqual({
      type: "http",
      url: "${REMOTE_URL}",
      headers: { Authorization: "Bearer ${REMOTE_TOKEN}" },
    });
    expect(codexMcp.mcpServers.local).toEqual({
      type: "stdio",
      command: "node",
      args: ["./srv.js"],
      env: { MODE: "native" },
      cwd: "${PLUGIN_ROOT}",
    });
  });

  it("omits mcp.json in agent-plugins-1.0 when only ${REMOTE_URL} is declared, and emits valid stdio/https:// mcp.json", async () => {
    const adapter = new CodexCliAdapter("working-tree", validators);

    // 1. Only ${REMOTE_URL} server -> portable mcp.json omitted
    const remoteOnlyDir = createTempPluginFixture(temp, {
      prefix: "codex-remote-only-",
      name: "codex-remote-only",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "codex-remote-only",
        version: "1.0.0",
      },
      skills: [{ name: "demo", frontmatterLines: ["name: demo", "description: Demo skill."] }],
      mcpSpecJson: {
        mcpServers: {
          remote: {
            type: "streamable-http",
            url: "${REMOTE_URL}",
          },
        },
      },
      metaJson: {
        targets: [{ id: "openai.codex.cli", packageFormat: "agent-plugins-1.0" }],
        components: [
          {
            id: "codex-remote-only:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "openai.codex.cli": "exact" },
          },
          {
            id: "codex-remote-only:mcp-server:remote",
            source: "mcp.spec.json",
            optional: true,
            translations: { "openai.codex.cli": "exact" },
          },
        ],
      },
    });
    const outRemoteOnly = temp.makeTempDir("codex-remote-only-out-");
    const remotePlugin = normalizePlugin(remoteOnlyDir, validators);
    await adapter.emit(adapter.plan(remotePlugin, remotePlugin.targets[0]!, registry), remoteOnlyDir, outRemoteOnly);
    const remoteVerify = await adapter.verify(outRemoteOnly);
    expect(remoteVerify.errors).toEqual([]);
    expect(remoteVerify.ok).toBe(true);
    expect(fs.existsSync(path.join(outRemoteOnly, "mcp.json"))).toBe(false);

    // 2. Valid stdio and https:// servers -> portable mcp.json emitted
    const validMcpDir = createTempPluginFixture(temp, {
      prefix: "codex-valid-mcp-",
      name: "codex-valid-mcp",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "codex-valid-mcp",
        version: "1.0.0",
      },
      skills: [{ name: "demo", frontmatterLines: ["name: demo", "description: Demo skill."] }],
      mcpSpecJson: {
        mcpServers: {
          local: {
            type: "stdio",
            command: "npx",
            args: ["-y", "demo-mcp"],
          },
          "https-api": {
            type: "streamable-http",
            url: "https://api.example.com/mcp",
            headers: { "X-Api": "ok" },
          },
        },
      },
      metaJson: {
        targets: [{ id: "openai.codex.cli", packageFormat: "agent-plugins-1.0" }],
        components: [
          {
            id: "codex-valid-mcp:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "openai.codex.cli": "exact" },
          },
          {
            id: "codex-valid-mcp:mcp-server:local",
            source: "mcp.spec.json",
            optional: false,
            translations: { "openai.codex.cli": "exact" },
          },
          {
            id: "codex-valid-mcp:mcp-server:https-api",
            source: "mcp.spec.json",
            optional: false,
            translations: { "openai.codex.cli": "exact" },
          },
        ],
      },
    });
    const outValidMcp = temp.makeTempDir("codex-valid-mcp-out-");
    const validPlugin = normalizePlugin(validMcpDir, validators);
    await adapter.emit(adapter.plan(validPlugin, validPlugin.targets[0]!, registry), validMcpDir, outValidMcp);
    const validVerify = await adapter.verify(outValidMcp);
    expect(validVerify.errors).toEqual([]);
    expect(validVerify.ok).toBe(true);
    expect(fs.existsSync(path.join(outValidMcp, "mcp.json"))).toBe(true);

    const mcp = JSON.parse(fs.readFileSync(path.join(outValidMcp, "mcp.json"), "utf8")) as {
      $schema: string;
      mcpServers: Record<string, unknown>;
    };
    expect(mcp.$schema).toBe("https://agent-plugins.org/schemas/1.0.0/mcp.schema.json");
    expect(mcp.mcpServers.local).toEqual({
      type: "stdio",
      command: "npx",
      args: ["-y", "demo-mcp"],
    });
    expect(mcp.mcpServers["https-api"]).toEqual({
      type: "streamable-http",
      url: "https://api.example.com/mcp",
      headers: { "X-Api": "ok" },
    });
  });

  it("prefers mcp.spec.json over a copied agent-plugin/mcp.json when both exist", async () => {
    const dir = createTempPluginFixture(temp, {
      prefix: "codex-mcp-precedence-",
      name: "codex-mcp-precedence",
      version: "1.0.0",
      pluginJson: {
        $schema: PLUGIN_SCHEMA_URL,
        name: "codex-mcp-precedence",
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
        targets: [{ id: "openai.codex.cli", packageFormat: "agent-plugins-1.0" }],
        components: [
          {
            id: "codex-mcp-precedence:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "openai.codex.cli": "exact" },
          },
          {
            id: "codex-mcp-precedence:mcp-server:spec-server",
            source: "mcp.spec.json",
            optional: false,
            translations: { "openai.codex.cli": "exact" },
          },
        ],
      },
    });
    const adapter = new CodexCliAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);
    const outDir = temp.makeTempDir("codex-mcp-precedence-out-");
    await adapter.emit(adapter.plan(plugin, plugin.targets[0]!, registry), dir, outDir);

    const verifyRes = await adapter.verify(outDir);
    expect(verifyRes.errors).toEqual([]);
    expect(verifyRes.ok).toBe(true);

    const mcp = JSON.parse(fs.readFileSync(path.join(outDir, "mcp.json"), "utf8")) as {
      mcpServers: Record<string, unknown>;
    };
    expect("spec-server" in mcp.mcpServers).toBe(true);
    expect("portable-only" in mcp.mcpServers).toBe(false);
  });

  it("reports verifyTargetFiles errors for .codex-plugin/plugin.json and portable plugin.json", async () => {
    const adapter = new CodexCliAdapter("working-tree", validators);

    // 1. Missing both manifests
    const missingDir = temp.makeTempDir("codex-missing-");
    const missingRes = await adapter.verify(missingDir, { requireReleaseMetadata: false });
    expect(missingRes.ok).toBe(false);
    expect(missingRes.errors).toContain("Missing plugin.json in emitted Codex output");

    // 2. Malformed .codex-plugin/plugin.json
    const malformedNative = temp.makeTempDir("codex-malformed-native-");
    fs.mkdirSync(path.join(malformedNative, ".codex-plugin"), { recursive: true });
    fs.writeFileSync(path.join(malformedNative, ".codex-plugin/plugin.json"), "{bad");
    const malformedNativeRes = await adapter.verify(malformedNative, { requireReleaseMetadata: false });
    expect(malformedNativeRes.ok).toBe(false);
    expect(malformedNativeRes.errors.some((e) => e.includes("Invalid .codex-plugin/plugin.json"))).toBe(true);

    // 3. .codex-plugin/plugin.json missing required name
    const noNameNative = temp.makeTempDir("codex-noname-native-");
    fs.mkdirSync(path.join(noNameNative, ".codex-plugin"), { recursive: true });
    fs.writeFileSync(path.join(noNameNative, ".codex-plugin/plugin.json"), JSON.stringify({ name: "" }));
    const noNameNativeRes = await adapter.verify(noNameNative, { requireReleaseMetadata: false });
    expect(noNameNativeRes.ok).toBe(false);
    expect(noNameNativeRes.errors).toContain(".codex-plugin/plugin.json missing required name");

    // 4. Malformed portable plugin.json
    const malformedPortable = temp.makeTempDir("codex-malformed-portable-");
    fs.writeFileSync(path.join(malformedPortable, "plugin.json"), "{bad");
    const malformedPortableRes = await adapter.verify(malformedPortable, { requireReleaseMetadata: false });
    expect(malformedPortableRes.ok).toBe(false);
    expect(malformedPortableRes.errors.some((e) => e.includes("Invalid plugin.json"))).toBe(true);

    // 5. Schema-invalid portable plugin.json
    const invalidPortable = temp.makeTempDir("codex-invalid-portable-");
    fs.writeFileSync(path.join(invalidPortable, "plugin.json"), JSON.stringify({ name: "demo" }));
    const invalidPortableRes = await adapter.verify(invalidPortable, { requireReleaseMetadata: false });
    expect(invalidPortableRes.ok).toBe(false);
    expect(invalidPortableRes.errors).toContain("Emitted plugin.json failed schema validation");
  });
});
