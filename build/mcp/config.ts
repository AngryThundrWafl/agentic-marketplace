import fs from "node:fs";
import path from "node:path";

export const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
export const RESERVED_MCP_ENV_KEYS = new Set(["PLUGIN_ROOT", "PLUGIN_DATA"]);

export type McpTransport = "stdio" | "streamable-http" | "sse";

export interface McpVariableSpec {
  name: string;
  title?: string;
  description?: string;
}

export interface McpServerBaseSpec {
  description?: string;
  timeoutSeconds?: number;
  enabledTools?: string[];
  disabledTools?: string[];
  exposure?: "direct" | "lazy";
  variables?: McpVariableSpec[];
}

export interface StdioMcpServerSpec extends McpServerBaseSpec {
  type: "stdio";
  command: string;
  args?: string[];
  env?: Record<string, string>;
  cwd?: string;
}

export interface RemoteMcpServerSpec extends McpServerBaseSpec {
  type: "streamable-http" | "sse";
  url: string;
  headers?: Record<string, string>;
}

export type McpServerSpec = StdioMcpServerSpec | RemoteMcpServerSpec;

export interface McpConfigDocument {
  $schema?: string;
  mcpServers: Record<string, McpServerSpec>;
}

export type McpUrlValidationResult =
  | { ok: true; url: URL }
  | {
      ok: false;
      code: "MCP_INVALID_URL" | "MCP_INVALID_URL_SCHEME" | "MCP_INSECURE_HTTP";
      message: string;
    };

/**
 * Validates an MCP remote endpoint URL against transport and loopback rules.
 */
export function validateMcpEndpointUrl(urlStr: string, serverName = "default"): McpUrlValidationResult {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return {
      ok: false,
      code: "MCP_INVALID_URL",
      message: `MCP server "${serverName}" has invalid URL: ${urlStr}`,
    };
  }

  if (parsed.protocol === "http:") {
    if (!LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) {
      return {
        ok: false,
        code: "MCP_INSECURE_HTTP",
        message: `MCP server "${serverName}" non-loopback endpoint must use HTTPS: ${urlStr}`,
      };
    }
    return { ok: true, url: parsed };
  }

  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      code: "MCP_INVALID_URL_SCHEME",
      message: `MCP server "${serverName}" URL must use http(s): ${urlStr}`,
    };
  }

  return { ok: true, url: parsed };
}

/**
 * Returns the first pair of HTTP header names that differ only in case, or null.
 */
export function findDuplicateHeaderPair(headers: Record<string, unknown>): [string, string] | null {
  const seen = new Map<string, string>();
  for (const headerName of Object.keys(headers)) {
    const lower = headerName.toLowerCase();
    const prev = seen.get(lower);
    if (prev !== undefined) {
      return [prev, headerName];
    }
    seen.set(lower, headerName);
  }
  return null;
}

/**
 * Returns any reserved Agent Plugins env keys (PLUGIN_ROOT, PLUGIN_DATA) present in an env map.
 */
export function findReservedEnvKeys(env: Record<string, unknown>): string[] {
  return Object.keys(env).filter((key) => RESERVED_MCP_ENV_KEYS.has(key));
}

/**
 * Loads agent-plugin/mcp.json from a plugin authoring root if present.
 */
export function loadPortableMcpConfig(pluginDir: string): McpConfigDocument | null {
  const mcpJsonPath = path.join(pluginDir, "agent-plugin/mcp.json");
  if (!fs.existsSync(mcpJsonPath)) return null;
  const parsed = JSON.parse(fs.readFileSync(mcpJsonPath, "utf8")) as McpConfigDocument;
  return {
    ...(parsed.$schema ? { $schema: parsed.$schema } : {}),
    mcpServers: parsed.mcpServers ?? {},
  };
}

/**
 * Loads `mcp.spec.json` (single-source MCP spec) or falls back to `agent-plugin/mcp.json`.
 */
export function loadEffectiveMcpConfig(pluginDir: string): McpConfigDocument | null {
  const specPath = path.join(pluginDir, "mcp.spec.json");
  if (fs.existsSync(specPath)) {
    const parsed = JSON.parse(fs.readFileSync(specPath, "utf8")) as McpConfigDocument;
    return {
      ...(parsed.$schema ? { $schema: parsed.$schema } : {}),
      mcpServers: parsed.mcpServers ?? {},
    };
  }
  return loadPortableMcpConfig(pluginDir);
}

const ENV_PLACEHOLDER_RE = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

/**
 * Extracts unique `${VAR}` placeholder names (excluding PLUGIN_ROOT and PLUGIN_DATA).
 */
export function extractEnvPlaceholders(value: unknown): string[] {
  const found = new Set<string>();
  const visit = (node: unknown): void => {
    if (typeof node === "string") {
      for (const match of node.matchAll(ENV_PLACEHOLDER_RE)) {
        const name = match[1];
        if (name && !RESERVED_MCP_ENV_KEYS.has(name)) {
          found.add(name);
        }
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (node && typeof node === "object") {
      for (const val of Object.values(node)) visit(val);
    }
  };
  visit(value);
  return Array.from(found);
}

/**
 * Translates `${VAR}` placeholders into target-specific syntax without reading process.env.
 */
export function translateEnvPlaceholders<T>(
  value: T,
  style: "dollar-braces" | "opencode-env" | "cursor-env",
): T {
  if (style === "dollar-braces") return value;

  if (typeof value === "string") {
    return value.replace(ENV_PLACEHOLDER_RE, (full, name: string) => {
      if (style === "cursor-env") {
        if (name === "PLUGIN_ROOT") return "${CURSOR_PLUGIN_ROOT}";
        if (name === "PLUGIN_DATA") return full;
        return `\${env:${name}}`;
      }
      return RESERVED_MCP_ENV_KEYS.has(name) ? full : `{env:${name}}`;
    }) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => translateEnvPlaceholders(item, style)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = translateEnvPlaceholders(v, style);
    }
    return out as T;
  }
  return value;
}
