import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { validateMcpFile } from "./validate-mcp.ts";
import { validatePluginDir } from "./validate-plugins.ts";
import { createTempDirTracker, getTestValidators } from "../tests/helpers/test-utils.ts";

const validators = getTestValidators();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

function createTempMcpPlugin(name: string, mcpJson: Record<string, unknown>): string {
  const dir = temp.makeTempDir(`phase2-${name}-`);

  fs.mkdirSync(path.join(dir, "agent-plugin/skills/default"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "agent-plugin/plugin.json"),
    JSON.stringify({
      $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
      name,
      version: "1.0.0",
    }),
  );
  fs.writeFileSync(
    path.join(dir, "agent-plugin/skills/default/SKILL.md"),
    "---\nname: default\ndescription: Default valid skill.\n---\n\n# Default\n",
  );
  fs.writeFileSync(path.join(dir, "agent-plugin/mcp.json"), JSON.stringify(mcpJson));
  fs.writeFileSync(
    path.join(dir, "meta.json"),
    JSON.stringify({
      targets: [{ id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" }],
      components: [
        {
          id: `${name}:skill:default`,
          source: "agent-plugin/skills/default/SKILL.md",
          optional: false,
          translations: { "github.copilot.cli": "exact" },
        },
      ],
    }),
  );

  return dir;
}

describe("MCP validation", () => {
  it("rejects non-loopback plain HTTP MCP endpoints", () => {
    const dir = createTempMcpPlugin("mcp-http-remote", {
      $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
      mcpServers: {
        remote: { type: "streamable-http", url: "http://example.com/mcp" },
      },
    });
    const res = validatePluginDir(dir, validators);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "MCP_INSECURE_HTTP")).toBe(true);
  });

  it("allows loopback HTTP MCP endpoints (localhost and 127.0.0.1)", () => {
    const dir = createTempMcpPlugin("mcp-http-loopback", {
      $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
      mcpServers: {
        local1: { type: "streamable-http", url: "http://localhost:3000/mcp" },
        local2: { type: "streamable-http", url: "http://127.0.0.1:8080/mcp" },
      },
    });
    const res = validatePluginDir(dir, validators);
    expect(res.issues).toEqual([]);
    expect(res.ok).toBe(true);
  });

  it("rejects duplicate HTTP header names differing only in case", () => {
    const dir = createTempMcpPlugin("mcp-dup-headers", {
      $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
      mcpServers: {
        api: {
          type: "streamable-http",
          url: "https://api.example.com/mcp",
          headers: {
            Authorization: "Bearer ${API_TOKEN}",
            authorization: "Bearer ${API_TOKEN}",
          },
        },
      },
    });
    const res = validatePluginDir(dir, validators);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "MCP_DUPLICATE_HEADER")).toBe(true);
  });

  it("rejects stdio commands containing shell command strings", () => {
    const dir = createTempMcpPlugin("mcp-stdio-shell", {
      $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
      mcpServers: {
        runner: {
          type: "stdio",
          command: "node ./server.js",
        },
      },
    });
    const res = validatePluginDir(dir, validators);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === "MCP_STDIO_SHELL_COMMAND")).toBe(true);
  });

  it("rejects ${PLUGIN_ROOT}/... symlink escapes for stdio command and cwd in validateMcpFile", () => {
    const outsideDir = temp.makeTempDir("mcp-outside-");
    const outsideBin = path.join(outsideDir, "runner.sh");
    fs.writeFileSync(outsideBin, "#!/bin/sh\necho hi\n");

    const dir = createTempMcpPlugin("mcp-symlink-escape", {
      $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
      mcpServers: {
        "cmd-escape": {
          type: "stdio",
          command: "${PLUGIN_ROOT}/bin/runner.sh",
        },
        "cwd-escape": {
          type: "stdio",
          command: "node",
          args: ["server.js"],
          cwd: "${PLUGIN_ROOT}/work",
        },
      },
    });

    const portableRoot = path.join(dir, "agent-plugin");
    fs.mkdirSync(path.join(portableRoot, "bin"), { recursive: true });
    fs.symlinkSync(outsideBin, path.join(portableRoot, "bin/runner.sh"));
    fs.symlinkSync(outsideDir, path.join(portableRoot, "work"));

    const res = validateMcpFile(
      "mcp-symlink-escape",
      path.join(portableRoot, "mcp.json"),
      portableRoot,
      validators.mcp,
    );
    const cmdServer = res.serverResults.find((s) => s.componentId === "mcp-symlink-escape:mcp-server:cmd-escape");
    const cwdServer = res.serverResults.find((s) => s.componentId === "mcp-symlink-escape:mcp-server:cwd-escape");

    expect(cmdServer?.ok).toBe(false);
    expect(cmdServer?.issues.some((i) => i.code === "MCP_PATH_ESCAPE")).toBe(true);
    expect(cwdServer?.ok).toBe(false);
    expect(cwdServer?.issues.some((i) => i.code === "MCP_PATH_ESCAPE")).toBe(true);
  });

  it("allows whole-URL placeholders in mcp.spec.json while rejecting partial insecure HTTP URLs", () => {
    const dir = temp.makeTempDir("mcp-spec-url-");
    const specPath = path.join(dir, "mcp.spec.json");
    fs.writeFileSync(
      specPath,
      JSON.stringify({
        mcpServers: {
          "whole-var": { type: "streamable-http", url: "${DOCKHAND_MCP_URL}" },
          "https-partial": { type: "streamable-http", url: "https://example.com/${MCP_PATH}" },
          "insecure-partial": { type: "streamable-http", url: "http://remote.example.com/${MCP_PATH}" },
        },
      }),
    );

    const res = validateMcpFile("spec-demo", specPath, dir, validators.mcpSpec, {
      allowEnvUrlPlaceholders: true,
    });
    expect(res.fileIssues).toEqual([]);
    expect(res.serverResults.find((s) => s.componentId === "spec-demo:mcp-server:whole-var")?.ok).toBe(true);
    expect(res.serverResults.find((s) => s.componentId === "spec-demo:mcp-server:https-partial")?.ok).toBe(true);
    const insecure = res.serverResults.find((s) => s.componentId === "spec-demo:mcp-server:insecure-partial");
    expect(insecure?.ok).toBe(false);
    expect(insecure?.issues.some((i) => i.code === "MCP_INSECURE_HTTP")).toBe(true);
  });
});
