/**
 * Shared OpenAI-compatible Chat Completions helper for Promptfoo providers.
 */

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_TIMEOUT_MS = 300_000;
const discoveredModelsByUrl = new Map();

/**
 * Expand `${VAR}` placeholders from `process.env` when present.
 * @param {string} value
 */
export function expandEnvVars(value) {
  return value.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, name) => {
    return process.env[name] ?? "";
  });
}

/**
 * Normalize an OpenAI-compatible base URL: assume `https://` when no scheme
 * is provided, strip trailing slashes, and append `/v1` when missing.
 * @param {string} raw
 */
export function normalizeBaseUrl(raw) {
  let url = raw.trim();
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }
  url = url.replace(/\/+$/, "");
  if (!url.endsWith("/v1")) {
    url = `${url}/v1`;
  }
  return url;
}

/**
 * Resolve OpenAI-compatible connection settings from provider config and env.
 * @param {Record<string, unknown>} [config]
 * @param {{ modelEnvKey?: string; fallbackModelEnvKey?: string }} [options]
 */
export function resolveOpenAIConfig(config = {}, options = {}) {
  const usingOmlxFallback =
    !config.apiBaseUrl && !process.env.OPENAI_BASE_URL && Boolean(process.env.OMLX_URL);

  const customBaseUrlRaw =
    (typeof config.apiBaseUrl === "string" && config.apiBaseUrl) ||
    process.env.OPENAI_BASE_URL ||
    process.env.OMLX_URL ||
    "";
  const expandedCustomBaseUrl = expandEnvVars(customBaseUrlRaw).trim();
  const expandedBaseUrl = expandedCustomBaseUrl || DEFAULT_BASE_URL;
  const baseUrl = normalizeBaseUrl(expandedBaseUrl);

  const apiKeyRaw =
    (typeof config.apiKey === "string" && config.apiKey) ||
    process.env.OPENAI_API_KEY ||
    (usingOmlxFallback ? process.env.OMLX_API_KEY : "") ||
    "";
  const apiKey = expandEnvVars(apiKeyRaw);

  const modelRaw =
    (typeof config.model === "string" && config.model) ||
    (options.modelEnvKey ? process.env[options.modelEnvKey] : undefined) ||
    (options.fallbackModelEnvKey ? process.env[options.fallbackModelEnvKey] : undefined) ||
    process.env.OPENAI_MODEL ||
    process.env.EVAL_MODEL ||
    process.env.OMLX_MODEL ||
    "";
  const model = expandEnvVars(modelRaw).trim();

  const timeoutMs = Number(process.env.OPENAI_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS);
  return {
    baseUrl,
    apiKey,
    model,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS,
  };
}

/**
 * Resolve OpenAI-compatible connection settings, auto-discovering the first
 * model from `GET ${baseUrl}/models` when `model` is unset and a custom
 * endpoint (`OMLX_URL` or `OPENAI_BASE_URL` / `config.apiBaseUrl`) is active.
 * @param {Record<string, unknown>} [config]
 * @param {{ modelEnvKey?: string }} [options]
 */
export async function resolveOpenAIConfigAsync(config = {}, options = {}) {
  const resolved = resolveOpenAIConfig(config, options);
  if (resolved.model) {
    return resolved;
  }

  const customBaseUrlRaw =
    (typeof config.apiBaseUrl === "string" && config.apiBaseUrl) ||
    process.env.OPENAI_BASE_URL ||
    process.env.OMLX_URL ||
    "";
  const hasCustomEndpoint = Boolean(expandEnvVars(customBaseUrlRaw).trim());
  if (!hasCustomEndpoint) {
    throw new Error(
      "Missing model: set OPENAI_MODEL (or config.model in promptfooconfig.yaml).",
    );
  }

  let discovered = discoveredModelsByUrl.get(resolved.baseUrl);
  if (!discovered) {
    const pending = (async () => {
      const headers = {};
      if (resolved.apiKey) {
        headers.Authorization = `Bearer ${resolved.apiKey}`;
      }
      const res = await fetch(`${resolved.baseUrl}/models`, {
        headers,
        signal: AbortSignal.timeout(Math.min(resolved.timeoutMs, 30_000)),
      });
      if (!res.ok) {
        throw new Error(
          `Missing model and failed to discover from ${resolved.baseUrl}/models (${res.status}). Set OPENAI_MODEL explicitly.`,
        );
      }
      const data = await res.json();
      const firstId = data?.data?.[0]?.id;
      if (typeof firstId !== "string" || !firstId.trim()) {
        throw new Error(
          `No models returned by ${resolved.baseUrl}/models. Set OPENAI_MODEL explicitly.`,
        );
      }
      return firstId.trim();
    })();
    discovered = pending.catch((err) => {
      if (discoveredModelsByUrl.get(resolved.baseUrl) === discovered) {
        discoveredModelsByUrl.delete(resolved.baseUrl);
      }
      throw err;
    });
    discoveredModelsByUrl.set(resolved.baseUrl, discovered);
  }

  return {
    ...resolved,
    model: await discovered,
  };
}

/**
 * Call an OpenAI-compatible `/chat/completions` endpoint.
 * @param {{
 *   baseUrl: string;
 *   apiKey?: string;
 *   model: string;
 *   messages: Array<Record<string, unknown>>;
 *   tools?: Array<Record<string, unknown>>;
 *   temperature?: number;
 *   timeoutMs?: number;
 * }} params
 */
export async function callChatCompletions({
  baseUrl,
  apiKey,
  model,
  messages,
  tools,
  temperature,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const headers = { "Content-Type": "application/json" };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const body = { model, messages };
  if (Array.isArray(tools) && tools.length > 0) {
    body.tools = tools;
    body.tool_choice = "auto";
  }
  if (typeof temperature === "number" && !Number.isNaN(temperature)) {
    body.temperature = temperature;
  }

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`OpenAI-compatible API error (${res.status}): ${text}`);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON from ${baseUrl}/chat/completions: ${text.slice(0, 300)}`);
  }

  const message = data?.choices?.[0]?.message;
  if (!message) {
    throw new Error(`Missing choices[0].message in response: ${text.slice(0, 300)}`);
  }

  const usage = data.usage ?? {};
  return {
    message,
    tokenUsage: {
      prompt: usage.prompt_tokens ?? 0,
      completion: usage.completion_tokens ?? 0,
      total: usage.total_tokens ?? 0,
    },
  };
}
