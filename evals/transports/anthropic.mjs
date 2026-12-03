import { expandEnvVars } from "../openai-client.mjs";
import { runStatelessTurnLoop } from "./index.mjs";

const DEFAULT_ANTHROPIC_BASE_URL = "https://api.anthropic.com/v1";
const DEFAULT_ANTHROPIC_VERSION = "2023-06-01";
const DEFAULT_MAX_TOKENS = 4096;
const DEFAULT_TIMEOUT_MS = 300_000;

/**
 * Resolve Anthropic Messages API configuration from provider config and env.
 * @param {Record<string, unknown>} [config]
 * @param {{ modelEnvKey?: string; fallbackModelEnvKey?: string }} [options]
 */
export function resolveAnthropicConfig(config = {}, options = {}) {
  const baseUrlRaw =
    (typeof config.apiBaseUrl === "string" && config.apiBaseUrl) ||
    process.env.ANTHROPIC_BASE_URL ||
    DEFAULT_ANTHROPIC_BASE_URL;
  const baseUrl = (expandEnvVars(baseUrlRaw) || DEFAULT_ANTHROPIC_BASE_URL).replace(/\/+$/, "");

  const apiKeyRaw =
    (typeof config.apiKey === "string" && config.apiKey) ||
    process.env.ANTHROPIC_API_KEY ||
    "";
  const apiKey = expandEnvVars(apiKeyRaw).trim();
  if (!apiKey) {
    throw new Error("Missing ANTHROPIC_API_KEY (or config.apiKey) for anthropic eval provider.");
  }

  const modelRaw =
    (typeof config.model === "string" && config.model) ||
    (options.modelEnvKey ? process.env[options.modelEnvKey] : undefined) ||
    (options.fallbackModelEnvKey ? process.env[options.fallbackModelEnvKey] : undefined) ||
    process.env.ANTHROPIC_MODEL ||
    process.env.EVAL_MODEL ||
    "";
  const model = expandEnvVars(modelRaw).trim();
  if (!model) {
    throw new Error("Missing model: set ANTHROPIC_MODEL or EVAL_MODEL (or config.model).");
  }

  const maxTokens = Number(config.maxTokens ?? process.env.ANTHROPIC_MAX_TOKENS ?? DEFAULT_MAX_TOKENS);
  const timeoutMs = Number(process.env.ANTHROPIC_TIMEOUT_MS ?? process.env.OPENAI_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS);

  return {
    baseUrl,
    apiKey,
    model,
    maxTokens: Number.isFinite(maxTokens) && maxTokens > 0 ? maxTokens : DEFAULT_MAX_TOKENS,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS,
  };
}

/**
 * Call Anthropic `POST /v1/messages`.
 */
async function callAnthropicMessages({
  baseUrl,
  apiKey,
  model,
  system,
  messages,
  tools,
  maxTokens,
  temperature,
  timeoutMs,
}) {
  const body = {
    model,
    max_tokens: maxTokens,
    messages,
  };
  if (system) {
    body.system = system;
  }
  if (Array.isArray(tools) && tools.length > 0) {
    body.tools = tools;
  }
  if (typeof temperature === "number" && !Number.isNaN(temperature)) {
    body.temperature = temperature;
  }

  const res = await fetch(`${baseUrl}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": DEFAULT_ANTHROPIC_VERSION,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Anthropic API error (${res.status}): ${text}`);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON from ${baseUrl}/messages: ${text.slice(0, 300)}`);
  }

  const content = Array.isArray(data?.content) ? data.content : [];
  const usage = data.usage ?? {};
  const promptTokens = usage.input_tokens ?? 0;
  const completionTokens = usage.output_tokens ?? 0;

  return {
    stopReason: data.stop_reason,
    content,
    tokenUsage: {
      prompt: promptTokens,
      completion: completionTokens,
      total: promptTokens + completionTokens,
    },
  };
}

/**
 * Anthropic Messages API transport.
 */
export const anthropicTransport = {
  async runAgentLoop({
    config,
    systemPrompt,
    userPrompt,
    tools,
    executeTool,
    maxTurns,
    temperature,
  }) {
    const resolved = resolveAnthropicConfig(config);
    const anthropicTools = tools.map((tool) => ({
      name: tool.name,
      description: tool.description ?? "",
      input_schema: tool.parameters ?? { type: "object", properties: {} },
    }));

    const messages = [{ role: "user", content: userPrompt }];

    const loopResult = await runStatelessTurnLoop({
      maxTurns,
      executeTool,
      async step() {
        const res = await callAnthropicMessages({
          baseUrl: resolved.baseUrl,
          apiKey: resolved.apiKey,
          model: resolved.model,
          system: systemPrompt,
          messages,
          tools: anthropicTools,
          maxTokens: resolved.maxTokens,
          temperature,
          timeoutMs: resolved.timeoutMs,
        });

        messages.push({ role: "assistant", content: res.content });

        const toolUses = res.content.filter((block) => block?.type === "tool_use");
        const text = res.content
          .filter((block) => block?.type === "text" && typeof block.text === "string")
          .map((block) => block.text)
          .join("\n");

        return {
          text,
          toolCalls: toolUses.map((block) => ({
            id: block.id,
            name: block.name,
            args: block.input && typeof block.input === "object" ? block.input : {},
          })),
          tokenUsage: res.tokenUsage,
          appendToolResults(results) {
            messages.push({
              role: "user",
              content: results.map((item) => ({
                type: "tool_result",
                tool_use_id: item.id,
                content: JSON.stringify(item.result),
              })),
            });
          },
        };
      },
    });

    return {
      ...loopResult,
      model: resolved.model,
    };
  },

  async completeText({ config, prompt, temperature }) {
    const resolved = resolveAnthropicConfig(config, {
      modelEnvKey: "ANTHROPIC_GRADER_MODEL",
      fallbackModelEnvKey: "EVAL_GRADER_MODEL",
    });

    let system;
    const messages = [];
    if (Array.isArray(prompt)) {
      const systemParts = [];
      for (const msg of prompt) {
        if (msg?.role === "system") {
          systemParts.push(String(msg.content ?? ""));
        } else if (msg?.role === "user" || msg?.role === "assistant") {
          messages.push({ role: msg.role, content: String(msg.content ?? "") });
        }
      }
      if (systemParts.length > 0) {
        system = systemParts.join("\n\n");
      }
    } else {
      messages.push({ role: "user", content: String(prompt) });
    }

    const res = await callAnthropicMessages({
      baseUrl: resolved.baseUrl,
      apiKey: resolved.apiKey,
      model: resolved.model,
      system,
      messages,
      maxTokens: resolved.maxTokens,
      temperature,
      timeoutMs: resolved.timeoutMs,
    });

    const text = res.content
      .filter((block) => block?.type === "text" && typeof block.text === "string")
      .map((block) => block.text)
      .join("\n");

    return {
      output: text,
      tokenUsage: res.tokenUsage,
      model: resolved.model,
    };
  },
};
