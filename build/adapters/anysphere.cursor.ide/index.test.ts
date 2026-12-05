import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CursorIdeAdapter } from "./index.ts";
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

describe("anysphere.cursor.ide adapter", () => {
  it("emits cursor-native mcp.json with ${env:VAR} and ${CURSOR_PLUGIN_ROOT}", async () => {
    const dir = temp.makeTempDir("cursor-native-");
    const outDir = temp.makeTempDir("cursor-native-out-");

    fs.mkdirSync(path.join(dir, "agent-plugin/skills/demo"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "agent-plugin/plugin.json"),
      JSON.stringify({
        $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
        name: "cursor-demo",
        version: "1.0.0",
        description: "Cursor demo",
      }),
    );
    fs.writeFileSync(
      path.join(dir, "agent-plugin/skills/demo/SKILL.md"),
      "---\nname: demo\ndescription: Demo skill.\n---\n\n# Demo\n",
    );
    fs.writeFileSync(
      path.join(dir, "mcp.spec.json"),
      JSON.stringify({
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
      }),
    );
    fs.writeFileSync(
      path.join(dir, "meta.json"),
      JSON.stringify({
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
      }),
    );

    const adapter = new CursorIdeAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);
    await adapter.emit(plan, dir, outDir);
    const verifyRes = await adapter.verify(outDir);
    expect(verifyRes.errors).toEqual([]);
    expect(verifyRes.ok).toBe(true);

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

  it("emits verified Cursor outputs for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new CursorIdeAdapter("working-tree", validators);
    const outRoot = temp.makeTempDir("cursor-repo-out-");

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const pluginDir = path.join(REPO_ROOT, "plugins", pluginName);
      const plugin = normalizePlugin(pluginDir, validators);
      const target = plugin.targets.find((t) => t.id === "anysphere.cursor.ide");
      if (!target) continue;
      const plan = adapter.plan(plugin, target, registry);
      const outDir = path.join(outRoot, pluginName);
      await adapter.emit(plan, pluginDir, outDir);
      const verifyRes = await adapter.verify(outDir);
      expect(verifyRes.errors).toEqual([]);
      expect(verifyRes.ok).toBe(true);
    }
  });
});
