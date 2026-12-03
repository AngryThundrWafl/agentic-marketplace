import { CopilotClient, RuntimeConnection, approveAll, defineTool } from "@github/copilot-sdk";
import { expandEnvVars } from "../openai-client.mjs";

export const DEFAULT_COPILOT_EVAL_MODEL = "claude-haiku-5.5";
const DEFAULT_TIMEOUT_MS = 300_000;

/**
 * Resolve GitHub Copilot configuration from provider config and env.
 * Defaults to `claude-haiku-5.5` (smallest/fastest Copilot model).
 * @param {Record<string, unknown>} [config]
 * @param {{ modelEnvKey?: string; fallbackModelEnvKey?: string }} [options]
 */
export function resolveCopilotConfig(config = {}, options = {}) {
  const modelRaw =
    (typeof config.model === "string" && config.model) ||
    (options.modelEnvKey ? process.env[options.modelEnvKey] : undefined) ||
    (options.fallbackModelEnvKey ? process.env[options.fallbackModelEnvKey] : undefined) ||
    process.env.COPILOT_MODEL ||
    process.env.EVAL_MODEL ||
    DEFAULT_COPILOT_EVAL_MODEL;
  const model = expandEnvVars(modelRaw).trim() || DEFAULT_COPILOT_EVAL_MODEL;

  const cliPathRaw =
    (typeof config.cliPath === "string" && config.cliPath) ||
    process.env.COPILOT_CLI_PATH ||
    "";
  const cliPath = expandEnvVars(cliPathRaw).trim();

  const timeoutMs = Number(
    process.env.COPILOT_TIMEOUT_MS ?? process.env.OPENAI_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS,
  );

  return {
    model,
    cliPath,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS,
  };
}

function createDefaultClient(cliPath) {
  const options = {
    logLevel: "error",
  };
  if (cliPath) {
    options.connection = RuntimeConnection.forStdio({ path: cliPath });
  }
  return new CopilotClient(options);
}

/**
 * Run a single Copilot SDK session with optional sandboxed custom tools.
 */
async function withCopilotSession({ config, model, cliPath, sessionConfig, timeoutMs, prompt }) {
  const clientFactory =
    typeof config._createClient === "function" ? config._createClient : createDefaultClient;
  const client = clientFactory(cliPath);
  const usage = { prompt: 0, completion: 0, total: 0 };
  let turns = 0;

  await client.start();
  try {
    const session = await client.createSession({
      model,
      streaming: false,
      onPermissionRequest: approveAll,
      ...sessionConfig,
    });

    const unsubUsage = session.on("assistant.usage", (event) => {
      const data = event?.data ?? {};
      const inputTokens = Number(data.inputTokens ?? 0);
      const outputTokens = Number(data.outputTokens ?? 0);
      usage.prompt += inputTokens;
      usage.completion += outputTokens;
      usage.total += inputTokens + outputTokens;
    });
    const unsubTurn = session.on("assistant.turn_start", () => {
      turns += 1;
    });

    try {
      const response = await session.sendAndWait({ prompt }, timeoutMs);
      const content = response?.data?.content;
      return {
        output: typeof content === "string" ? content : "",
        turns: Math.max(turns, 1),
        tokenUsage: usage,
      };
    } finally {
      unsubUsage?.();
      unsubTurn?.();
      await session.disconnect?.();
    }
  } finally {
    await client.stop();
  }
}

/**
 * GitHub Copilot SDK transport (`@github/copilot-sdk`).
 */
export const copilotTransport = {
  async runAgentLoop({ config, systemPrompt, userPrompt, tools, executeTool, timeoutMs }) {
    const resolved = resolveCopilotConfig(config);
    const effectiveTimeout = timeoutMs ?? resolved.timeoutMs;

    const sdkTools = tools.map((tool) =>
      defineTool(tool.name, {
        description: tool.description ?? "",
        parameters: tool.parameters ?? { type: "object", properties: {} },
        skipPermission: true,
        handler: async (args) => {
          return executeTool(tool.name, args && typeof args === "object" ? args : {});
        },
      }),
    );
    const toolNames = tools.map((t) => t.name);

    const res = await withCopilotSession({
      config,
      model: resolved.model,
      cliPath: resolved.cliPath,
      timeoutMs: effectiveTimeout,
      prompt: userPrompt,
      sessionConfig: {
        systemMessage: {
          mode: "replace",
          content: systemPrompt,
        },
        tools: sdkTools,
        availableTools: toolNames,
        excludedTools: ["builtin:*"],
      },
    });

    return {
      output: res.output,
      completed: true,
      turns: res.turns,
      tokenUsage: res.tokenUsage,
      model: resolved.model,
    };
  },

  async completeText({ config, prompt }) {
    const resolved = resolveCopilotConfig(config, {
      modelEnvKey: "COPILOT_GRADER_MODEL",
      fallbackModelEnvKey: "EVAL_GRADER_MODEL",
    });

    let systemPrompt;
    let userPrompt;
    if (Array.isArray(prompt)) {
      const systemParts = [];
      const userParts = [];
      for (const msg of prompt) {
        if (msg?.role === "system") {
          systemParts.push(String(msg.content ?? ""));
        } else {
          userParts.push(`${msg?.role ?? "user"}: ${String(msg?.content ?? "")}`);
        }
      }
      if (systemParts.length > 0) {
        systemPrompt = systemParts.join("\n\n");
      }
      userPrompt = userParts.join("\n\n");
    } else {
      userPrompt = String(prompt);
    }

    const sessionConfig = {
      tools: [],
      availableTools: [],
      excludedTools: ["builtin:*"],
    };
    if (systemPrompt) {
      sessionConfig.systemMessage = { mode: "replace", content: systemPrompt };
    }

    const res = await withCopilotSession({
      config,
      model: resolved.model,
      cliPath: resolved.cliPath,
      timeoutMs: resolved.timeoutMs,
      prompt: userPrompt,
      sessionConfig,
    });

    return {
      output: res.output,
      tokenUsage: res.tokenUsage,
      model: resolved.model,
    };
  },
};
