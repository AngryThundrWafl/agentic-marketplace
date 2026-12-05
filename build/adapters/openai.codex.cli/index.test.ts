import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CodexCliAdapter } from "./index.ts";
import { normalizePlugin } from "../../model/normalize.ts";
import {
  createTempDirTracker,
  getTestRegistry,
  getTestValidators,
} from "../../../tests/helpers/test-utils.ts";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("openai.codex.cli adapter", () => {
  it("emits and verifies agent-plugins-1.0 and codex-native packages", async () => {
    const dir = temp.makeTempDir("codex-src-");
    const outPortable = temp.makeTempDir("codex-portable-");
    const outNative = temp.makeTempDir("codex-native-");

    fs.mkdirSync(path.join(dir, "agent-plugin/skills/demo"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "agent-plugin/plugin.json"),
      JSON.stringify({
        $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
        name: "codex-demo",
        version: "1.0.0",
        description: "Codex demo",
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
        },
      }),
    );
    fs.writeFileSync(
      path.join(dir, "meta.json"),
      JSON.stringify({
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
        ],
      }),
    );

    const adapter = new CodexCliAdapter("working-tree", validators);
    const plugin = normalizePlugin(dir, validators);

    await adapter.emit(adapter.plan(plugin, plugin.targets[0]!, registry), dir, outPortable);
    expect((await adapter.verify(outPortable)).ok).toBe(true);
    expect(fs.existsSync(path.join(outPortable, "plugin.json"))).toBe(true);

    await adapter.emit(adapter.plan(plugin, plugin.targets[1]!, registry), dir, outNative);
    expect((await adapter.verify(outNative)).ok).toBe(true);
    expect(fs.existsSync(path.join(outNative, ".codex-plugin/plugin.json"))).toBe(true);
    expect(fs.existsSync(path.join(outNative, ".mcp.json"))).toBe(true);
    const codexMcp = JSON.parse(fs.readFileSync(path.join(outNative, ".mcp.json"), "utf8")) as {
      mcpServers: { remote: { type: string; url: string } };
    };
    expect(codexMcp.mcpServers.remote).toEqual({
      type: "http",
      url: "${REMOTE_URL}",
      headers: { Authorization: "Bearer ${REMOTE_TOKEN}" },
    });
  });
});
