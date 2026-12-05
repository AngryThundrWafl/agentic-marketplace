import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { TranslationPlan } from "../translate/plan.ts";
import {
  extractEnvPlaceholders,
  translateEnvPlaceholders,
  validateMcpEndpointUrl,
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
  const declaredVars = new Map((spec.variables ?? []).map((v) => [v.name, v]));
  const vars = extractEnvPlaceholders(spec).map((name) => {
    const declared = declaredVars.get(name);
    return {
      name,
      title: declared?.title ?? name,
      ...(declared?.description ? { description: declared.description } : {}),
    };
  });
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

function toCursorServerEntry(spec: McpServerSpec): Record<string, unknown> {
  if (spec.type === "stdio") {
    return {
      type: "stdio",
      command: translateEnvPlaceholders(spec.command, "cursor-env"),
      ...(spec.args ? { args: translateEnvPlaceholders(spec.args, "cursor-env") } : {}),
      ...(spec.env ? { env: translateEnvPlaceholders(spec.env, "cursor-env") } : {}),
      ...(spec.cwd ? { cwd: translateEnvPlaceholders(spec.cwd, "cursor-env") } : {}),
    };
  }
  return {
    type: spec.type,
    url: translateEnvPlaceholders(spec.url, "cursor-env"),
    ...(spec.headers ? { headers: translateEnvPlaceholders(spec.headers, "cursor-env") } : {}),
  };
}

function toPortableServerEntry(name: string, spec: McpServerSpec): Record<string, unknown> | null {
  if (spec.type === "stdio") {
    return {
      type: "stdio",
      command: spec.command,
      ...(spec.args ? { args: spec.args } : {}),
      ...(spec.env ? { env: spec.env } : {}),
      ...(spec.cwd ? { cwd: spec.cwd } : {}),
    };
  }
  if (!validateMcpEndpointUrl(spec.url, name).ok) {
    return null;
  }
  return {
    type: spec.type,
    url: spec.url,
    ...(spec.headers ? { headers: spec.headers } : {}),
  };
}

function toOpenCodeServerEntry(name: string, spec: McpServerSpec): Record<string, unknown> {
  if (spec.type === "stdio") {
    if (spec.cwd !== undefined) {
      throw new Error(
        `OpenCode MCP server "${name}" does not support explicit stdio cwd ("${spec.cwd}"); mark it unsupported or omit cwd.`,
      );
    }
    return {
      type: "local",
      command: translateEnvPlaceholders([spec.command, ...(spec.args ?? [])], "opencode-env"),
      ...(spec.env ? { environment: translateEnvPlaceholders(spec.env, "opencode-env") } : {}),
    };
  }
  return {
    type: "remote",
    url: translateEnvPlaceholders(spec.url, "opencode-env"),
    ...(spec.headers ? { headers: translateEnvPlaceholders(spec.headers, "opencode-env") } : {}),
  };
}

function getEmittedMcpServerEntries(
  mcpConfig: McpConfigDocument,
  plan?: TranslationPlan,
): Array<[string, McpServerSpec]> {
  const entries = Object.entries(mcpConfig.mcpServers);
  if (!plan) return entries;

  const mcpPlanComponents = plan.components.filter((c) => c.component.type === "mcp-server");
  if (mcpPlanComponents.length === 0) return entries;

  const emittedNames = new Set<string>();
  for (const planned of mcpPlanComponents) {
    if (planned.action === "emit" && planned.component.metadata.kind === "mcp-server") {
      emittedNames.add(planned.component.metadata.serverName);
    }
  }
  return entries.filter(([name]) => emittedNames.has(name));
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
  plan?: TranslationPlan,
): void {
  const entries = getEmittedMcpServerEntries(mcpConfig, plan);
  if (entries.length === 0) return;

  if (targetId === "anthropic.claude-code.cli" || targetId === "openai.codex.cli:codex-native") {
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
      servers[name] = toOpenCodeServerEntry(name, spec);
    }
    existing.$schema ??= "https://opencode.ai/config.json";
    existing.mcp = { servers };
    fs.writeFileSync(dest, `${JSON.stringify(existing, null, 2)}\n`);
    return;
  }

  if (targetId === "anysphere.cursor.ide") {
    const dest = path.join(outputDir, "mcp.json");
    if (fs.existsSync(dest)) return;
    const mcpServers: Record<string, unknown> = {};
    for (const [name, spec] of entries) {
      mcpServers[name] = toCursorServerEntry(spec);
    }
    fs.writeFileSync(dest, `${JSON.stringify({ mcpServers }, null, 2)}\n`);
    return;
  }

  if (targetId === "github.copilot.cli" || targetId === "openai.codex.cli") {
    const dest = path.join(outputDir, "mcp.json");
    if (fs.existsSync(dest)) return;
    const mcpServers: Record<string, unknown> = {};
    for (const [name, spec] of entries) {
      const entry = toPortableServerEntry(name, spec);
      if (entry) {
        mcpServers[name] = entry;
      }
    }
    if (Object.keys(mcpServers).length === 0) return;
    fs.writeFileSync(
      dest,
      `${JSON.stringify({ $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json", mcpServers }, null, 2)}\n`,
    );
    return;
  }

  if (targetId === "earendil.pi.package") {
    copyPiMcpRuntime(outputDir);
    const indexPath = path.join(outputDir, "extensions/index.js");
    if (fs.existsSync(indexPath)) return;

    const filteredServers: Record<string, McpServerSpec> = {};
    for (const [name, spec] of entries) {
      filteredServers[name] = spec;
    }

    const serversPath = path.join(outputDir, "extensions/mcp-servers.json");
    fs.writeFileSync(
      serversPath,
      `${JSON.stringify({ mcpServers: filteredServers }, null, 2)}\n`,
    );

    const pluginSlug = plan?.plugin.name ?? path.basename(path.dirname(outputDir));
    const entrySource = `import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { registerDeclaredMcpServers } from "./mcp-runtime.js";

const EXT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = path.resolve(EXT_DIR, "..");
const SERVERS_CONFIG = JSON.parse(
  fs.readFileSync(path.join(EXT_DIR, "mcp-servers.json"), "utf8"),
);

/**
 * Pi coding agent extension registering declared MCP servers from mcp-servers.json.
 *
 * @param {import("@earendil-works/pi-coding-agent").ExtensionAPI} pi
 */
export default function declaredMcpExtension(pi) {
  const dataRoot = process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local/share");
  const defaultPluginData = path.join(dataRoot, "pi-mcp", ${JSON.stringify(pluginSlug)});
  const runtimeEnv = {
    ...process.env,
    PLUGIN_ROOT: process.env.PLUGIN_ROOT || PKG_ROOT,
    PLUGIN_DATA: process.env.PLUGIN_DATA || defaultPluginData,
  };
  registerDeclaredMcpServers(pi, SERVERS_CONFIG, runtimeEnv);
}
`;
    fs.writeFileSync(indexPath, entrySource);
  }
}
