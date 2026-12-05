import fs from "node:fs";
import path from "node:path";
import type { ValidateFunction } from "ajv";
import { findDuplicateHeaderPair, validateMcpEndpointUrl } from "./mcp/config.ts";
import { isInsideRoot, isSuspiciousPathString, type ValidationIssue } from "./validation/common.ts";

export interface ComponentValidationResult {
  componentId: string;
  type: "skill" | "mcp-server";
  ok: boolean;
  issues: ValidationIssue[];
}

interface McpServerEntry {
  type?: unknown;
  command?: unknown;
  cwd?: unknown;
  url?: unknown;
  headers?: unknown;
}

export function validateMcpFile(
  pluginName: string,
  mcpJsonPath: string,
  portableRoot: string,
  mcpValidator: ValidateFunction,
  options?: { allowEnvUrlPlaceholders?: boolean },
): { fileIssues: ValidationIssue[]; serverResults: ComponentValidationResult[] } {
  const fileIssues: ValidationIssue[] = [];
  const serverResults: ComponentValidationResult[] = [];

  let parsed: { mcpServers?: Record<string, McpServerEntry> };
  try {
    parsed = JSON.parse(fs.readFileSync(mcpJsonPath, "utf8")) as {
      mcpServers?: Record<string, McpServerEntry>;
    };
  } catch (err) {
    fileIssues.push({
      code: "MCP_JSON_PARSE_ERROR",
      message: `Failed to parse mcp.json: ${String(err)}`,
      file: mcpJsonPath,
    });
    return { fileIssues, serverResults };
  }

  if (!mcpValidator(parsed)) {
    for (const err of mcpValidator.errors ?? []) {
      fileIssues.push({
        code: "MCP_SCHEMA_INVALID",
        message: `mcp.json ${err.instancePath || "/"}: ${err.message ?? "schema error"}`,
        file: mcpJsonPath,
      });
    }
  }

  const resolvedPortableRoot = fs.realpathSync(portableRoot);
  const servers = parsed.mcpServers ?? {};

  for (const [serverName, server] of Object.entries(servers)) {
    const componentId = `${pluginName}:mcp-server:${serverName}`;
    const issues: ValidationIssue[] = [];

    if (!server || typeof server !== "object") {
      issues.push({
        code: "MCP_SERVER_INVALID",
        message: `MCP server "${serverName}" must be an object`,
        file: mcpJsonPath,
      });
      serverResults.push({ componentId, type: "mcp-server", ok: false, issues });
      continue;
    }

    if (server.type === "stdio") {
      if (typeof server.command === "string") {
        if (/\s/.test(server.command.trim())) {
          issues.push({
            code: "MCP_STDIO_SHELL_COMMAND",
            message: `MCP stdio server "${serverName}" command must be a single executable token, not a shell string: "${server.command}"`,
            file: mcpJsonPath,
          });
        }
        const strippedCmd = server.command.replace(/^\$\{PLUGIN_(?:ROOT|DATA)\}\//, "./");
        if (isSuspiciousPathString(strippedCmd)) {
          issues.push({
            code: "MCP_PATH_ESCAPE",
            message: `MCP server "${serverName}" command contains disallowed path traversal: ${server.command}`,
            file: mcpJsonPath,
          });
        } else if (server.command.startsWith("./") || server.command.startsWith("${PLUGIN_ROOT}/")) {
          const target = path.resolve(resolvedPortableRoot, strippedCmd);
          if (fs.existsSync(target) && !isInsideRoot(fs.realpathSync(target), resolvedPortableRoot)) {
            issues.push({
              code: "MCP_PATH_ESCAPE",
              message: `MCP server "${serverName}" command resolves outside package root: ${server.command}`,
              file: mcpJsonPath,
            });
          }
        }
      }

      if (typeof server.cwd === "string") {
        const strippedCwd = server.cwd.replace(/^\$\{PLUGIN_(?:ROOT|DATA)\}(?:\/|$)/, "./");
        if (isSuspiciousPathString(strippedCwd)) {
          issues.push({
            code: "MCP_PATH_ESCAPE",
            message: `MCP server "${serverName}" cwd contains disallowed traversal: ${server.cwd}`,
            file: mcpJsonPath,
          });
        } else if (
          server.cwd.startsWith("./") ||
          server.cwd === "${PLUGIN_ROOT}" ||
          server.cwd.startsWith("${PLUGIN_ROOT}/")
        ) {
          const target = path.resolve(resolvedPortableRoot, strippedCwd);
          if (fs.existsSync(target) && !isInsideRoot(fs.realpathSync(target), resolvedPortableRoot)) {
            issues.push({
              code: "MCP_PATH_ESCAPE",
              message: `MCP server "${serverName}" cwd resolves outside package root: ${server.cwd}`,
              file: mcpJsonPath,
            });
          }
        }
      }
    } else if (server.type === "streamable-http" || server.type === "sse") {
      if (typeof server.url === "string") {
        const isWholeUrlPlaceholder = /^\$\{[A-Za-z_][A-Za-z0-9_]*\}$/.test(server.url.trim());
        if (!(options?.allowEnvUrlPlaceholders && isWholeUrlPlaceholder)) {
          const urlToCheck = options?.allowEnvUrlPlaceholders
            ? server.url.replace(/\$\{[A-Za-z_][A-Za-z0-9_]*\}/g, "placeholder")
            : server.url;
          const urlCheck = validateMcpEndpointUrl(urlToCheck, serverName);
          if (!urlCheck.ok) {
            issues.push({
              code: urlCheck.code,
              message: urlCheck.message,
              file: mcpJsonPath,
            });
          }
        }
      }

      if (server.headers && typeof server.headers === "object" && !Array.isArray(server.headers)) {
        const dup = findDuplicateHeaderPair(server.headers as Record<string, unknown>);
        if (dup) {
          issues.push({
            code: "MCP_DUPLICATE_HEADER",
            message: `MCP server "${serverName}" has duplicate HTTP header names differing only in case: "${dup[0]}" and "${dup[1]}"`,
            file: mcpJsonPath,
          });
        }
      }
    }

    serverResults.push({
      componentId,
      type: "mcp-server",
      ok: issues.length === 0,
      issues,
    });
  }

  return { fileIssues, serverResults };
}
