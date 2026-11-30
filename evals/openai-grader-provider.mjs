import { callChatCompletions, resolveOpenAIConfigAsync } from "./openai-client.mjs";

/**
 * Promptfoo custom grader provider for `llm-rubric` assertions, reusing the
 * same `OPENAI_BASE_URL` / `OPENAI_API_KEY` / `OPENAI_MODEL` (or optional
 * `OPENAI_GRADER_MODEL`) environment variables.
 */
export default class OpenAIGraderProvider {
  constructor(options = {}) {
    this.providerId = options.id || "openai-compatible-grader";
    this.config = options.config || {};
  }

  id() {
    return this.providerId;
  }

  async callApi(prompt) {
    const { baseUrl, apiKey, model, timeoutMs } = await resolveOpenAIConfigAsync(this.config, {
      modelEnvKey: "OPENAI_GRADER_MODEL",
    });

    const messages = Array.isArray(prompt)
      ? prompt
      : [{ role: "user", content: String(prompt) }];

    const { message, tokenUsage } = await callChatCompletions({
      baseUrl,
      apiKey,
      model,
      messages,
      timeoutMs,
    });

    return {
      output: typeof message.content === "string" ? message.content : "",
      tokenUsage,
    };
  }
}
