import { callChatCompletions, resolveOpenAIConfigAsync } from "../openai-client.mjs";
import { runStatelessTurnLoop } from "./index.mjs";

/**
 * OpenAI-compatible `/v1/chat/completions` transport.
 */
export const openaiTransport = {
  async runAgentLoop({
    config,
    systemPrompt,
    userPrompt,
    tools,
    executeTool,
    maxTurns,
    temperature,
  }) {
    const resolved = await resolveOpenAIConfigAsync(config, {
      fallbackModelEnvKey: "EVAL_MODEL",
    });
    const openAITools = tools.map((tool) => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description ?? "",
        parameters: tool.parameters ?? { type: "object", properties: {} },
      },
    }));

    const messages = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ];

    const loopResult = await runStatelessTurnLoop({
      maxTurns,
      executeTool,
      async step() {
        const { message, tokenUsage } = await callChatCompletions({
          baseUrl: resolved.baseUrl,
          apiKey: resolved.apiKey,
          model: resolved.model,
          messages,
          tools: openAITools,
          temperature,
          timeoutMs: resolved.timeoutMs,
        });

        messages.push(message);
        const pendingCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
        const toolCalls = pendingCalls.map((call) => {
          let args = {};
          try {
            args = call?.function?.arguments ? JSON.parse(call.function.arguments) : {};
          } catch {
            args = { raw: call?.function?.arguments };
          }
          return {
            id: call.id,
            name: call?.function?.name,
            args,
          };
        });

        return {
          text: typeof message.content === "string" ? message.content : "",
          toolCalls,
          tokenUsage,
          appendToolResults(results) {
            for (const item of results) {
              messages.push({
                role: "tool",
                tool_call_id: item.id,
                content: JSON.stringify(item.result),
              });
            }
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
    const { baseUrl, apiKey, model, timeoutMs } = await resolveOpenAIConfigAsync(config, {
      modelEnvKey: "OPENAI_GRADER_MODEL",
      fallbackModelEnvKey: "EVAL_GRADER_MODEL",
    });
    const messages = Array.isArray(prompt)
      ? prompt
      : [{ role: "user", content: String(prompt) }];

    const { message, tokenUsage } = await callChatCompletions({
      baseUrl,
      apiKey,
      model,
      messages,
      temperature,
      timeoutMs,
    });

    return {
      output: typeof message.content === "string" ? message.content : "",
      tokenUsage,
      model,
    };
  },
};
