export const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
export const RESERVED_ENV_KEYS = new Set(["PLUGIN_ROOT", "PLUGIN_DATA"]);

const ENV_PLACEHOLDER_RE = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

/**
 * Resolves `${VAR}` placeholders from `env`. Fails closed if any referenced variable is unset or empty.
 *
 * @param {string} template
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ ok: true; value: string; missing: string[] } | { ok: false; value: string; missing: string[] }}
 */
export function interpolateEnvString(template, env = process.env) {
  const missing = [];
  const value = template.replace(ENV_PLACEHOLDER_RE, (_full, varName) => {
    const raw = env[varName];
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (!trimmed) {
      missing.push(varName);
      return "";
    }
    return trimmed;
  });

  if (missing.length > 0) {
    return { ok: false, value: "", missing: Array.from(new Set(missing)) };
  }
  return { ok: true, value, missing: [] };
}

/**
 * Checks that a URL is valid and uses HTTPS (or HTTP on a loopback host).
 *
 * @param {string} urlStr
 * @returns {boolean}
 */
export function isAllowedMcpUrl(urlStr) {
  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    return false;
  }
  if (parsed.protocol === "https:") return true;
  return parsed.protocol === "http:" && LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
}

/**
 * Finds case-insensitive duplicate header names.
 *
 * @param {Record<string, unknown>} headers
 * @returns {[string, string] | null}
 */
export function findDuplicateHeader(headers) {
  const seen = new Map();
  for (const name of Object.keys(headers)) {
    const lower = name.toLowerCase();
    const prev = seen.get(lower);
    if (prev !== undefined) return [prev, name];
    seen.set(lower, name);
  }
  return null;
}

/**
 * Filters tool names or tool objects according to `enabledTools` / `disabledTools` policy.
 *
 * @template {string | { name: string }} T
 * @param {T[]} tools
 * @param {{ enabledTools?: string[]; disabledTools?: string[] }} [policy]
 * @returns {T[]}
 */
export function filterTools(tools, policy = {}) {
  const enabled = Array.isArray(policy.enabledTools) ? new Set(policy.enabledTools) : null;
  const disabled = Array.isArray(policy.disabledTools) ? new Set(policy.disabledTools) : null;

  return tools.filter((entry) => {
    const name = typeof entry === "string" ? entry : entry.name;
    if (enabled && !enabled.has(name)) return false;
    if (disabled && disabled.has(name)) return false;
    return true;
  });
}

/**
 * Validates and resolves environment placeholders for a single declared MCP server.
 *
 * @param {string} serverName
 * @param {Record<string, unknown>} spec
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ ok: true; config: Record<string, unknown> } | { ok: false; reason: string }}
 */
export function resolveServerRegistration(serverName, spec, env = process.env) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    return { ok: false, reason: `Server "${serverName}" spec must be an object` };
  }

  const type = spec.type;
  if (type !== "stdio" && type !== "streamable-http" && type !== "sse") {
    return { ok: false, reason: `Server "${serverName}" has unsupported type: ${String(type)}` };
  }

  const optionalMeta = {
    ...(typeof spec.description === "string" ? { description: spec.description } : {}),
    ...(typeof spec.exposure === "string" ? { exposure: spec.exposure } : {}),
    ...(typeof spec.timeoutSeconds === "number" ? { timeoutSeconds: spec.timeoutSeconds } : {}),
    ...(Array.isArray(spec.enabledTools) ? { enabledTools: spec.enabledTools } : {}),
    ...(Array.isArray(spec.disabledTools) ? { disabledTools: spec.disabledTools } : {}),
  };

  if (type === "stdio") {
    if (typeof spec.command !== "string" || spec.command.trim().length === 0) {
      return { ok: false, reason: `Stdio server "${serverName}" missing command` };
    }
    const cmdRes = interpolateEnvString(spec.command, env);
    if (!cmdRes.ok) {
      return { ok: false, reason: `Missing env var(s) for command: ${cmdRes.missing.join(", ")}` };
    }
    if (/\s/.test(cmdRes.value.trim())) {
      return { ok: false, reason: `Stdio server "${serverName}" command must be a single token` };
    }

    const resolvedArgs = [];
    if (Array.isArray(spec.args)) {
      for (const arg of spec.args) {
        if (typeof arg !== "string") continue;
        const argRes = interpolateEnvString(arg, env);
        if (!argRes.ok) {
          return { ok: false, reason: `Missing env var(s) for args: ${argRes.missing.join(", ")}` };
        }
        resolvedArgs.push(argRes.value);
      }
    }

    /** @type {Record<string, string>} */
    const resolvedEnv = {};
    if (spec.env && typeof spec.env === "object" && !Array.isArray(spec.env)) {
      for (const [k, v] of Object.entries(spec.env)) {
        if (RESERVED_ENV_KEYS.has(k)) {
          return { ok: false, reason: `Reserved env key "${k}" is forbidden` };
        }
        if (typeof v !== "string") continue;
        const envRes = interpolateEnvString(v, env);
        if (!envRes.ok) {
          return { ok: false, reason: `Missing env var(s) for env.${k}: ${envRes.missing.join(", ")}` };
        }
        resolvedEnv[k] = envRes.value;
      }
    }

    let resolvedCwd;
    if (typeof spec.cwd === "string") {
      const cwdRes = interpolateEnvString(spec.cwd, env);
      if (!cwdRes.ok) {
        return { ok: false, reason: `Missing env var(s) for cwd: ${cwdRes.missing.join(", ")}` };
      }
      resolvedCwd = cwdRes.value;
    }

    return {
      ok: true,
      config: {
        type: "stdio",
        command: cmdRes.value,
        ...(Array.isArray(spec.args) ? { args: resolvedArgs } : {}),
        ...(Object.keys(resolvedEnv).length > 0 ? { env: resolvedEnv } : {}),
        ...(resolvedCwd !== undefined ? { cwd: resolvedCwd } : {}),
        ...optionalMeta,
      },
    };
  }

  // Remote transport: streamable-http or sse
  if (typeof spec.url !== "string" || spec.url.trim().length === 0) {
    return { ok: false, reason: `Remote server "${serverName}" missing url` };
  }
  const urlRes = interpolateEnvString(spec.url, env);
  if (!urlRes.ok) {
    return { ok: false, reason: `Missing env var(s) for url: ${urlRes.missing.join(", ")}` };
  }
  if (!isAllowedMcpUrl(urlRes.value)) {
    return { ok: false, reason: `Disallowed or invalid MCP URL for "${serverName}"` };
  }

  /** @type {Record<string, string>} */
  const resolvedHeaders = {};
  if (spec.headers && typeof spec.headers === "object" && !Array.isArray(spec.headers)) {
    const dup = findDuplicateHeader(spec.headers);
    if (dup) {
      return { ok: false, reason: `Duplicate HTTP header names: "${dup[0]}" and "${dup[1]}"` };
    }
    for (const [k, v] of Object.entries(spec.headers)) {
      if (typeof v !== "string") continue;
      const hdrRes = interpolateEnvString(v, env);
      if (!hdrRes.ok) {
        return { ok: false, reason: `Missing env var(s) for header "${k}": ${hdrRes.missing.join(", ")}` };
      }
      resolvedHeaders[k] = hdrRes.value;
    }
  }

  return {
    ok: true,
    config: {
      url: urlRes.value,
      ...(Object.keys(resolvedHeaders).length > 0 ? { headers: resolvedHeaders } : {}),
      ...optionalMeta,
    },
  };
}

/**
 * Registers all valid declared MCP servers with a Pi extension host.
 * Fails closed per server when required env vars are missing or validation fails.
 *
 * @param {{ registerMcpServer: (name: string, config: Record<string, unknown>) => void }} pi
 * @param {Record<string, unknown>} serversConfig
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ registered: string[]; skipped: Array<{ name: string; reason: string }> }}
 */
export function registerDeclaredMcpServers(pi, serversConfig, env = process.env) {
  const rawServers =
    serversConfig &&
    typeof serversConfig === "object" &&
    "mcpServers" in serversConfig &&
    serversConfig.mcpServers &&
    typeof serversConfig.mcpServers === "object"
      ? /** @type {Record<string, Record<string, unknown>>} */ (serversConfig.mcpServers)
      : /** @type {Record<string, Record<string, unknown>>} */ (serversConfig ?? {});

  const registered = [];
  const skipped = [];

  for (const [serverName, spec] of Object.entries(rawServers)) {
    const result = resolveServerRegistration(serverName, spec, env);
    if (!result.ok) {
      skipped.push({ name: serverName, reason: result.reason });
      continue;
    }
    pi.registerMcpServer(serverName, result.config);
    registered.push(serverName);
  }

  return { registered, skipped };
}
