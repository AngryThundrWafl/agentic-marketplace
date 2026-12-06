import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { normalizePlugin } from "./normalize.ts";
import {
  createTempDirTracker,
  createTempPluginFixture,
  getTestValidators,
  readPluginVersion,
  REPO_ROOT,
} from "../../tests/helpers/test-utils.ts";

const validators = getTestValidators();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

const PLUGIN_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const MCP_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json";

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

  it("rejects invalid plugins before normalizing", () => {
    expect(() =>
      normalizePlugin(path.join(REPO_ROOT, "tests/fixtures/validation/invalid-empty"), validators),
    ).toThrow(/Cannot normalize invalid plugin/);
  });

  it("fails closed when an override or canonical file is not declared in meta.json", () => {
    const overrideDir = temp.makeTempDir("phase3-unlisted-override-");
    fs.cpSync(path.join(REPO_ROOT, "tests/fixtures/validation/valid-minimal"), overrideDir, { recursive: true });
    fs.mkdirSync(path.join(overrideDir, "overrides/github.copilot.cli"), { recursive: true });
    fs.writeFileSync(path.join(overrideDir, "overrides/github.copilot.cli/extra.json"), "{}");

    expect(() => normalizePlugin(overrideDir, validators)).toThrow(/Unlisted component/);

    const canonicalDir = temp.makeTempDir("phase3-unlisted-canonical-");
    fs.cpSync(path.join(REPO_ROOT, "tests/fixtures/validation/valid-minimal"), canonicalDir, { recursive: true });
    fs.mkdirSync(path.join(canonicalDir, "canonical/agents"), { recursive: true });
    fs.writeFileSync(path.join(canonicalDir, "canonical/agents/extra.md"), "# Extra\n");

    expect(() => normalizePlugin(canonicalDir, validators)).toThrow(/Unlisted component/);
  });

  it("normalizes native-override, canonical components, skill compatibility/bodyLines, sse transport, and missing-server fallback", () => {
    const dir = createTempPluginFixture(temp, {
      name: "norm-all",
      pluginJson: { $schema: PLUGIN_SCHEMA, name: "norm-all", version: "1.2.3" },
      skills: [
        {
          name: "with-compat",
          description: "Skill with compatibility.",
          compatibility: "  Requires git and node >= 20  ",
          body: "# Heading\n\nLine two\nLine three",
        },
        {
          name: "no-compat",
          description: "Skill without compatibility.",
          body: "# Single line",
        },
      ],
      mcpJson: {
        $schema: MCP_SCHEMA,
        mcpServers: {
          "local-runner": {
            type: "stdio",
            command: "node",
            args: ["server.js"],
          },
          "events-sse": {
            type: "sse",
            url: "https://sse.example.com/events",
          },
        },
      },
      metaJson: {
        targets: [
          { id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" },
          { id: "anthropic.claude-code.cli", packageFormat: "claude-native" },
        ],
        components: [
          {
            id: "norm-all:skill:with-compat",
            source: "agent-plugin/skills/with-compat/SKILL.md",
            optional: false,
            translations: { "github.copilot.cli": "exact", "anthropic.claude-code.cli": "exact" },
          },
          {
            id: "norm-all:skill:no-compat",
            source: "agent-plugin/skills/no-compat/SKILL.md",
            optional: false,
            translations: { "github.copilot.cli": "exact", "anthropic.claude-code.cli": "exact" },
          },
          {
            id: "norm-all:mcp-server:local-runner",
            source: "agent-plugin/mcp.json",
            optional: false,
            translations: { "github.copilot.cli": "exact", "anthropic.claude-code.cli": "exact" },
          },
          {
            id: "norm-all:mcp-server:events-sse",
            source: "agent-plugin/mcp.json",
            optional: false,
            translations: { "github.copilot.cli": "exact", "anthropic.claude-code.cli": "exact" },
          },
          {
            id: "norm-all:mcp-server:undeclared-in-mcp",
            source: "agent-plugin/mcp.json",
            optional: true,
            translations: { "github.copilot.cli": "unsupported", "anthropic.claude-code.cli": "unsupported" },
          },
          {
            id: "norm-all:native-override:claude-settings",
            source: "overrides/anthropic.claude-code.cli/settings.json",
            optional: true,
            translations: { "github.copilot.cli": "unsupported", "anthropic.claude-code.cli": "exact" },
          },
          {
            id: "norm-all:agent:reviewer",
            source: "canonical/agents/reviewer.md",
            optional: true,
            translations: { "github.copilot.cli": "unsupported", "anthropic.claude-code.cli": "equivalent" },
          },
        ],
      },
      extraFiles: {
        "overrides/anthropic.claude-code.cli/settings.json": "{}\n",
        "canonical/agents/reviewer.md": "# Reviewer\n",
      },
    });

    const normalized = normalizePlugin(dir, validators);

    const withCompat = normalized.components.find((c) => c.id === "norm-all:skill:with-compat");
    expect(withCompat?.metadata).toEqual({
      kind: "skill",
      name: "with-compat",
      description: "Skill with compatibility.",
      compatibility: "Requires git and node >= 20",
      bodyLines: 4,
    });

    const noCompat = normalized.components.find((c) => c.id === "norm-all:skill:no-compat");
    expect(noCompat?.metadata).toEqual({
      kind: "skill",
      name: "no-compat",
      description: "Skill without compatibility.",
      bodyLines: 1,
    });

    const stdioComp = normalized.components.find((c) => c.id === "norm-all:mcp-server:local-runner");
    expect(stdioComp?.metadata).toEqual({
      kind: "mcp-server",
      serverName: "local-runner",
      transport: "stdio",
    });

    const sseComp = normalized.components.find((c) => c.id === "norm-all:mcp-server:events-sse");
    expect(sseComp?.metadata).toEqual({
      kind: "mcp-server",
      serverName: "events-sse",
      transport: "sse",
    });

    const fallbackComp = normalized.components.find((c) => c.id === "norm-all:mcp-server:undeclared-in-mcp");
    expect(fallbackComp?.metadata).toEqual({
      kind: "mcp-server",
      serverName: "undeclared-in-mcp",
      transport: "streamable-http",
    });

    const overrideComp = normalized.components.find((c) => c.id === "norm-all:native-override:claude-settings");
    expect(overrideComp?.sourceFormat).toBe("native");
    expect(overrideComp?.metadata).toEqual({
      kind: "native-override",
      targetId: "anthropic.claude-code.cli",
      relativePath: "overrides/anthropic.claude-code.cli/settings.json",
    });

    const agentComp = normalized.components.find((c) => c.id === "norm-all:agent:reviewer");
    expect(agentComp?.sourceFormat).toBe("native");
    expect(agentComp?.metadata).toEqual({
      kind: "agent",
      relativePath: "canonical/agents/reviewer.md",
    });
  });
});
