import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  extractEnvPlaceholders,
  translateEnvPlaceholders,
  type McpConfigDocument,
  type McpServerSpec,
} from "./config.ts";

const PI_RUNTIME_SOURCE = fileURLToPath(new URL("./pi-runtime.js", import.meta.url));

function toClaudeServerEntry(spec: McpServerSpec): Record<string, unknown> {
  if (spec.type === "stdio") {
    return {
      type: "stdio",
      command: spec.command,
      ...(spec.args ? { args: spec.args } : {}),
      ...(spec.env ? { env: spec.env } : {}),
      ...(spec.cwd ? { cwd: spec.cwd } : {}),
    };
  }
  return {
    type: spec.type === "streamable-http" ? "http" : "sse",
    url: spec.url,
    ...(spec.headers ? { headers: spec.headers } : {}),
  };
}

function toAntigravityServerEntry(spec: McpServerSpec): Record<string, unknown> {
  const vars = extractEnvPlaceholders(spec).map((name) => ({ name, title: name }));
  const common = {
    ...(vars.length > 0 ? { variables: vars } : {}),
    ...(spec.timeoutSeconds !== undefined ? { timeoutSeconds: spec.timeoutSeconds } : {}),
    ...(spec.enabledTools ? { enabledTools: spec.enabledTools } : {}),
  };

  if (spec.type === "stdio") {
    return {
      command: spec.command,
      ...(spec.args ? { args: spec.args } : {}),
      ...(spec.env ? { env: spec.env } : {}),
      ...(spec.cwd ? { cwd: spec.cwd } : {}),
      ...common,
    };
  }
  return {
    serverUrl: spec.url,
    ...(spec.headers ? { headers: spec.headers } : {}),
    ...common,
  };
}

function toOpenCodeServerEntry(spec: McpServerSpec): Record<string, unknown> {
  if (spec.type === "stdio") {
    return {
      type: "local",
      command: [spec.command, ...(spec.args ?? [])],
      ...(spec.env ? { environment: translateEnvPlaceholders(spec.env, "opencode-env") } : {}),
    };
  }
  return {
    type: "remote",
    url: translateEnvPlaceholders(spec.url, "opencode-env"),
    ...(spec.headers ? { headers: translateEnvPlaceholders(spec.headers, "opencode-env") } : {}),
  };
}

/**
 * Copies the shared Pi MCP runtime module into `extensions/mcp-runtime.js`.
 */
export function copyPiMcpRuntime(outputDir: string): void {
  const extDir = path.join(outputDir, "extensions");
  fs.mkdirSync(extDir, { recursive: true });
  fs.copyFileSync(PI_RUNTIME_SOURCE, path.join(extDir, "mcp-runtime.js"));
}

/**
 * Emits target-native MCP configuration or extension files from `agent-plugin/mcp.json`
 * when no manual override has already written the target file.
 */
export function emitTargetMcpArtifacts(
  targetId: string,
  mcpConfig: McpConfigDocument,
  outputDir: string,
): void {
  const entries = Object.entries(mcpConfig.mcpServers);
  if (entries.length === 0) return;

  if (targetId === "anthropic.claude-code.cli") {
    const dest = path.join(outputDir, ".mcp.json");
    if (fs.existsSync(dest)) return;
    const mcpServers: Record<string, unknown> = {};
    for (const [name, spec] of entries) {
      mcpServers[name] = toClaudeServerEntry(spec);
    }
    fs.writeFileSync(dest, `${JSON.stringify({ mcpServers }, null, 2)}\n`);
    return;
  }

  if (targetId === "google.antigravity.app") {
    const dest = path.join(outputDir, "mcp_config.json");
    if (fs.existsSync(dest)) return;
    const mcpServers: Record<string, unknown> = {};
    for (const [name, spec] of entries) {
      mcpServers[name] = toAntigravityServerEntry(spec);
    }
    fs.writeFileSync(dest, `${JSON.stringify({ mcpServers }, null, 2)}\n`);
    return;
  }

  if (targetId === "opencode.opencode.cli") {
    const dest = path.join(outputDir, "opencode.json");
    let existing: Record<string, unknown> = {};
    if (fs.existsSync(dest)) {
      existing = JSON.parse(fs.readFileSync(dest, "utf8")) as Record<string, unknown>;
    }
    const existingMcp = existing.mcp as { servers?: unknown } | undefined;
    if (existingMcp && typeof existingMcp === "object" && existingMcp.servers) return;

    const servers: Record<string, unknown> = {};
    for (const [name, spec] of entries) {
      servers[name] = toOpenCodeServerEntry(spec);
    }
    existing.$schema ??= "https://opencode.ai/config.json";
    existing.mcp = { servers };
    fs.writeFileSync(dest, `${JSON.stringify(existing, null, 2)}\n`);
    return;
  }

  if (targetId === "earendil.pi.package") {
    copyPiMcpRuntime(outputDir);
    const indexPath = path.join(outputDir, "extensions/index.js");
    if (fs.existsSync(indexPath)) return;

    const serversPath = path.join(outputDir, "extensions/mcp-servers.json");
    fs.writeFileSync(
      serversPath,
      `${JSON.stringify({ mcpServers: mcpConfig.mcpServers }, null, 2)}\n`,
    );

    const entrySource = `import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { registerDeclaredMcpServers } from "./mcp-runtime.js";

const EXT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SERVERS_CONFIG = JSON.parse(
  fs.readFileSync(path.join(EXT_DIR, "mcp-servers.json"), "utf8"),
);

/**
 * Pi coding agent extension registering declared MCP servers from mcp-servers.json.
 *
 * @param {import("@earendil-works/pi-coding-agent").ExtensionAPI} pi
 */
export default function declaredMcpExtension(pi) {
  registerDeclaredMcpServers(pi, SERVERS_CONFIG);
}
`;
    fs.writeFileSync(indexPath, entrySource);
  }
}
