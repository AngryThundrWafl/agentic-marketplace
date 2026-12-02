import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { normalizePlugin } from "./normalize.ts";
import {
  createTempDirTracker,
  getTestValidators,
  readPluginVersion,
  REPO_ROOT,
} from "../../tests/helpers/test-utils.ts";

const validators = getTestValidators();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("NormalizedPlugin model", () => {
  it("normalizes dockhand-gitops and prompt-engineering into typed NormalizedPlugin models", () => {
    const dockhand = normalizePlugin(path.join(REPO_ROOT, "plugins/dockhand-gitops"), validators);
    expect(dockhand.name).toBe("dockhand-gitops");
    expect(dockhand.version).toBe(readPluginVersion("dockhand-gitops"));
    expect(dockhand.secrets.map((s) => s.name)).toEqual(["DOCKHAND_MCP_URL", "DOCKHAND_MCP_AUTH_TOKEN"]);
    expect(dockhand.components.some((c) => c.id === "dockhand-gitops:skill:dockhand-gitops")).toBe(true);

    const promptEng = normalizePlugin(path.join(REPO_ROOT, "plugins/prompt-engineering"), validators);
    expect(promptEng.name).toBe("prompt-engineering");
    expect(promptEng.version).toBe(readPluginVersion("prompt-engineering"));
    expect(promptEng.components.filter((c) => c.type === "skill")).toHaveLength(2);
  });

  it("fails closed when an override file is not declared in meta.json", () => {
    const dir = temp.makeTempDir("phase3-unlisted-");
    fs.cpSync(path.join(REPO_ROOT, "tests/fixtures/validation/valid-minimal"), dir, { recursive: true });
    fs.mkdirSync(path.join(dir, "overrides/github.copilot.cli"), { recursive: true });
    fs.writeFileSync(path.join(dir, "overrides/github.copilot.cli/extra.json"), "{}");

    expect(() => normalizePlugin(dir, validators)).toThrow(/Unlisted component/);
  });

  it("reads actual stdio transport from mcp.json during normalizePlugin", () => {
    const dir = temp.makeTempDir("phase2-mcp-stdio-norm-");
    fs.mkdirSync(path.join(dir, "agent-plugin/skills/default"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "agent-plugin/plugin.json"),
      JSON.stringify({
        $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
        name: "mcp-stdio-norm",
        version: "1.0.0",
      }),
    );
    fs.writeFileSync(
      path.join(dir, "agent-plugin/skills/default/SKILL.md"),
      "---\nname: default\ndescription: Default valid skill.\n---\n\n# Default\n",
    );
    fs.writeFileSync(
      path.join(dir, "agent-plugin/mcp.json"),
      JSON.stringify({
        $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
        mcpServers: {
          "local-runner": {
            type: "stdio",
            command: "node",
            args: ["server.js"],
          },
        },
      }),
    );
    fs.writeFileSync(
      path.join(dir, "meta.json"),
      JSON.stringify({
        targets: [{ id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" }],
        components: [
          {
            id: "mcp-stdio-norm:skill:default",
            source: "agent-plugin/skills/default/SKILL.md",
            optional: false,
            translations: { "github.copilot.cli": "exact" },
          },
          {
            id: "mcp-stdio-norm:mcp-server:local-runner",
            source: "agent-plugin/mcp.json",
            optional: false,
            translations: { "github.copilot.cli": "exact" },
          },
        ],
      }),
    );

    const normalized = normalizePlugin(dir, validators);
    const mcpComp = normalized.components.find((c) => c.id === "mcp-stdio-norm:mcp-server:local-runner");
    expect(mcpComp?.metadata).toEqual({
      kind: "mcp-server",
      serverName: "local-runner",
      transport: "stdio",
    });
  });
});
