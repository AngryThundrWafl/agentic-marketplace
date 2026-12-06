import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { validateMcpFile } from "./validate-mcp.ts";
import { createTempDirTracker, getTestValidators } from "../tests/helpers/test-utils.ts";

const validators = getTestValidators();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

const MCP_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json";

function writeTempMcpJson(
  prefix: string,
  content: Record<string, unknown> | string,
  fileName = "mcp.json",
): { rootDir: string; mcpPath: string } {
  const rootDir = temp.makeTempDir(`mcp-${prefix}-`);
  const mcpPath = path.join(rootDir, fileName);
  fs.writeFileSync(mcpPath, typeof content === "string" ? content : JSON.stringify(content));
  return { rootDir, mcpPath };
}

describe("MCP validation", () => {
  it("rejects non-loopback plain HTTP MCP endpoints", () => {
    const { rootDir, mcpPath } = writeTempMcpJson("http-remote", {
      $schema: MCP_SCHEMA,
      mcpServers: {
        remote: { type: "streamable-http", url: "http://example.com/mcp" },
      },
    });
    const res = validateMcpFile("mcp-http-remote", mcpPath, rootDir, validators.mcp);
    expect(res.fileIssues).toEqual([]);
    expect(res.serverResults[0]?.ok).toBe(false);
    expect(res.serverResults[0]?.issues.some((i) => i.code === "MCP_INSECURE_HTTP")).toBe(true);
  });

  it("allows loopback HTTP MCP endpoints (localhost, 127.0.0.1, and [::1])", () => {
    const { rootDir, mcpPath } = writeTempMcpJson("http-loopback", {
      $schema: MCP_SCHEMA,
      mcpServers: {
        local1: { type: "streamable-http", url: "http://localhost:3000/mcp" },
        local2: { type: "streamable-http", url: "http://127.0.0.1:8080/mcp" },
        local3: { type: "streamable-http", url: "http://[::1]:9090/mcp" },
      },
    });
    const res = validateMcpFile("mcp-http-loopback", mcpPath, rootDir, validators.mcp);
    expect(res.fileIssues).toEqual([]);
    expect(res.serverResults).toHaveLength(3);
    expect(res.serverResults.every((s) => s.ok && s.issues.length === 0)).toBe(true);
  });

  it("rejects duplicate HTTP header names differing only in case", () => {
    const { rootDir, mcpPath } = writeTempMcpJson("dup-headers", {
      $schema: MCP_SCHEMA,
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
    const res = validateMcpFile("mcp-dup-headers", mcpPath, rootDir, validators.mcp);
    expect(res.fileIssues).toEqual([]);
    expect(res.serverResults[0]?.ok).toBe(false);
    expect(res.serverResults[0]?.issues.some((i) => i.code === "MCP_DUPLICATE_HEADER")).toBe(true);
  });

  it("rejects stdio commands containing shell command strings", () => {
    const { rootDir, mcpPath } = writeTempMcpJson("stdio-shell", {
      $schema: MCP_SCHEMA,
      mcpServers: {
        runner: {
          type: "stdio",
          command: "node ./server.js",
        },
      },
    });
    const res = validateMcpFile("mcp-stdio-shell", mcpPath, rootDir, validators.mcp);
    expect(res.fileIssues).toEqual([]);
    expect(res.serverResults[0]?.ok).toBe(false);
    expect(res.serverResults[0]?.issues.some((i) => i.code === "MCP_STDIO_SHELL_COMMAND")).toBe(true);
  });

  it("reports MCP_JSON_PARSE_ERROR, MCP_SCHEMA_INVALID, and MCP_SERVER_INVALID", () => {
    const parseErr = writeTempMcpJson("parse-err", "{ bad json");
    const parseRes = validateMcpFile("bad-json", parseErr.mcpPath, parseErr.rootDir, validators.mcp);
    expect(parseRes.fileIssues.some((i) => i.code === "MCP_JSON_PARSE_ERROR")).toBe(true);
    expect(parseRes.serverResults).toEqual([]);

    const schemaErr = writeTempMcpJson("schema-err", {
      $schema: MCP_SCHEMA,
      extraField: true,
      mcpServers: {},
    });
    const schemaRes = validateMcpFile("bad-schema", schemaErr.mcpPath, schemaErr.rootDir, validators.mcp);
    expect(schemaRes.fileIssues.some((i) => i.code === "MCP_SCHEMA_INVALID")).toBe(true);

    const serverErr = writeTempMcpJson("server-err", {
      $schema: MCP_SCHEMA,
      mcpServers: {
        broken: "not-an-object",
      },
    });
    const serverRes = validateMcpFile("bad-server", serverErr.mcpPath, serverErr.rootDir, validators.mcp);
    expect(serverRes.fileIssues.some((i) => i.code === "MCP_SCHEMA_INVALID")).toBe(true);
    expect(serverRes.serverResults[0]?.ok).toBe(false);
    expect(serverRes.serverResults[0]?.issues.some((i) => i.code === "MCP_SERVER_INVALID")).toBe(true);
  });

  it("rejects command and cwd path traversal (.. and absolute paths) while allowing cwd=${PLUGIN_ROOT}", () => {
    const { rootDir, mcpPath } = writeTempMcpJson("path-checks", {
      $schema: MCP_SCHEMA,
      mcpServers: {
        "cmd-rel-escape": { type: "stdio", command: "../outside.sh" },
        "cmd-abs": { type: "stdio", command: "/usr/local/bin/server" },
        "cwd-rel-escape": { type: "stdio", command: "node", cwd: "./../../outside" },
        "cwd-root-escape": { type: "stdio", command: "node", cwd: "${PLUGIN_ROOT}/../outside" },
        "cwd-plugin-root": { type: "stdio", command: "node", cwd: "${PLUGIN_ROOT}" },
      },
    });

    const res = validateMcpFile("path-demo", mcpPath, rootDir, validators.mcp);
    const byId = new Map(res.serverResults.map((s) => [s.componentId, s]));

    for (const key of ["cmd-rel-escape", "cmd-abs", "cwd-rel-escape", "cwd-root-escape"]) {
      const server = byId.get(`path-demo:mcp-server:${key}`);
      expect(server?.ok).toBe(false);
      expect(server?.issues.some((i) => i.code === "MCP_PATH_ESCAPE")).toBe(true);
    }

    const pluginRootCwd = byId.get("path-demo:mcp-server:cwd-plugin-root");
    expect(pluginRootCwd?.ok).toBe(true);
    expect(pluginRootCwd?.issues).toEqual([]);
  });

  it("validates sse transport and rejects whole-URL ${VAR} placeholders in portable mcp.json", () => {
    const { rootDir, mcpPath } = writeTempMcpJson("sse-and-placeholder", {
      $schema: MCP_SCHEMA,
      mcpServers: {
        "sse-ok": {
          type: "sse",
          url: "https://sse.example.com/events",
          headers: { Authorization: "Bearer ${SSE_TOKEN}" },
        },
        "sse-insecure": {
          type: "sse",
          url: "http://sse.example.com/events",
        },
        "whole-var-disallowed": {
          type: "streamable-http",
          url: "${DOCKHAND_MCP_URL}",
        },
      },
    });

    const res = validateMcpFile("sse-demo", mcpPath, rootDir, validators.mcp);
    expect(res.fileIssues).toEqual([]);
    expect(res.serverResults.find((s) => s.componentId === "sse-demo:mcp-server:sse-ok")?.ok).toBe(true);

    const sseInsecure = res.serverResults.find((s) => s.componentId === "sse-demo:mcp-server:sse-insecure");
    expect(sseInsecure?.ok).toBe(false);
    expect(sseInsecure?.issues.some((i) => i.code === "MCP_INSECURE_HTTP")).toBe(true);

    const wholeVar = res.serverResults.find((s) => s.componentId === "sse-demo:mcp-server:whole-var-disallowed");
    expect(wholeVar?.ok).toBe(false);
    expect(wholeVar?.issues.some((i) => i.code === "MCP_INVALID_URL")).toBe(true);
  });

  it("rejects ${PLUGIN_ROOT}/... symlink escapes for stdio command and cwd in validateMcpFile", () => {
    const outsideDir = temp.makeTempDir("mcp-outside-");
    const outsideBin = path.join(outsideDir, "runner.sh");
    fs.writeFileSync(outsideBin, "#!/bin/sh\necho hi\n");

    const { rootDir, mcpPath } = writeTempMcpJson("symlink-escape", {
      $schema: MCP_SCHEMA,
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

    fs.mkdirSync(path.join(rootDir, "bin"), { recursive: true });
    fs.symlinkSync(outsideBin, path.join(rootDir, "bin/runner.sh"));
    fs.symlinkSync(outsideDir, path.join(rootDir, "work"));

    const res = validateMcpFile(
      "mcp-symlink-escape",
      mcpPath,
      rootDir,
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
    const { rootDir, mcpPath } = writeTempMcpJson(
      "spec-url",
      {
        mcpServers: {
          "whole-var": { type: "streamable-http", url: "${DOCKHAND_MCP_URL}" },
          "https-partial": { type: "streamable-http", url: "https://example.com/${MCP_PATH}" },
          "insecure-partial": { type: "streamable-http", url: "http://remote.example.com/${MCP_PATH}" },
        },
      },
      "mcp.spec.json",
    );

    const res = validateMcpFile("spec-demo", mcpPath, rootDir, validators.mcpSpec, {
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
