import { anthropicTransport } from "./anthropic.mjs";
import { copilotTransport } from "./copilot.mjs";
import { openaiTransport } from "./openai.mjs";

const PROVIDER_ALIASES = new Map([
  ["openai", "openai"],
  ["openai-compatible", "openai"],
  ["local", "openai"],
  ["anthropic", "anthropic"],
  ["claude", "anthropic"],
  ["copilot", "copilot"],
  ["github-copilot", "copilot"],
]);

const TRANSPORTS = {
  openai: openaiTransport,
  anthropic: anthropicTransport,
  copilot: copilotTransport,
};

/**
 * Resolve the canonical transport name from provider config and environment.
 * @param {Record<string, unknown>} [config]
 * @param {{ providerEnvKey?: string }} [options]
 */
export function resolveProviderName(config = {}, options = {}) {
  const raw =
    (typeof config.provider === "string" && config.provider) ||
    (options.providerEnvKey ? process.env[options.providerEnvKey] : undefined) ||
    process.env.EVAL_PROVIDER ||
    "openai";
  const normalized = String(raw).trim().toLowerCase();
  const canonical = PROVIDER_ALIASES.get(normalized);
  if (!canonical) {
    throw new Error(
      `Unsupported eval provider "${raw}". Expected one of: openai, anthropic, copilot.`,
    );
  }
  return canonical;
}

/**
 * Return the transport implementation for a canonical provider name.
 * @param {string} providerName
 */
export function getTransport(providerName) {
  const transport = TRANSPORTS[providerName];
  if (!transport) {
    throw new Error(`Unknown transport: ${providerName}`);
  }
  return transport;
}

/**
 * Shared multi-turn tool-calling loop for stateless HTTP transports.
 * @param {{
 *   maxTurns: number;
 *   executeTool: (name: string, args: Record<string, unknown>) => Promise<unknown>;
 *   step: () => Promise<{
 *     text: string;
 *     toolCalls: Array<{ id: string; name: string; args: Record<string, unknown> }>;
 *     tokenUsage: { prompt: number; completion: number; total: number };
 *     appendToolResults: (results: Array<{ id: string; name: string; result: unknown }>) => void;
 *   }>;
 * }} params
 */
export async function runStatelessTurnLoop({ maxTurns, executeTool, step }) {
  const totalUsage = { prompt: 0, completion: 0, total: 0 };
  let turns = 0;

  for (let turn = 0; turn < maxTurns; turn += 1) {
    turns += 1;
    const res = await step();
    totalUsage.prompt += res.tokenUsage.prompt;
    totalUsage.completion += res.tokenUsage.completion;
    totalUsage.total += res.tokenUsage.total;

    if (res.toolCalls.length === 0) {
      return {
        output: res.text,
        completed: true,
        turns,
        tokenUsage: totalUsage,
      };
    }

    const toolResults = [];
    for (const call of res.toolCalls) {
      const result = await executeTool(call.name, call.args);
      toolResults.push({ id: call.id, name: call.name, result });
    }
    res.appendToolResults(toolResults);
  }

  return {
    output: "",
    completed: false,
    turns,
    tokenUsage: totalUsage,
  };
}
