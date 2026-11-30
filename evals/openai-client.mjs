/**
 * Shared OpenAI-compatible Chat Completions helper for Promptfoo providers.
 */

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_TIMEOUT_MS = 120_000;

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
 * @param {{ modelEnvKey?: string }} [options]
 */
export function resolveOpenAIConfig(config = {}, options = {}) {
  const baseUrlRaw =
    (typeof config.apiBaseUrl === "string" && config.apiBaseUrl) ||
    process.env.OPENAI_BASE_URL ||
    DEFAULT_BASE_URL;
  const expandedBaseUrl = expandEnvVars(baseUrlRaw) || DEFAULT_BASE_URL;
  const baseUrl = normalizeBaseUrl(expandedBaseUrl);

  const apiKeyRaw =
    (typeof config.apiKey === "string" && config.apiKey) ||
    process.env.OPENAI_API_KEY ||
    "";
  const apiKey = expandEnvVars(apiKeyRaw);

  const modelRaw =
    (typeof config.model === "string" && config.model) ||
    (options.modelEnvKey ? process.env[options.modelEnvKey] : undefined) ||
    process.env.OPENAI_MODEL ||
    "";
  const model = expandEnvVars(modelRaw).trim();

  if (!model) {
    throw new Error(
      "Missing model: set OPENAI_MODEL (or config.model in promptfooconfig.yaml).",
    );
  }

  const timeoutMs = Number(process.env.OPENAI_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS);
  return {
    baseUrl,
    apiKey,
    model,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS,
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
