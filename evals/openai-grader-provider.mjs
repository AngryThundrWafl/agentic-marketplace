import { getTransport, resolveProviderName } from "./transports/index.mjs";

/**
 * Promptfoo custom grader provider for `llm-rubric` assertions, supporting
 * OpenAI-compatible, Anthropic Claude, and GitHub Copilot transports via
 * `EVAL_GRADER_PROVIDER` (defaulting to `EVAL_PROVIDER` or `openai`).
 */
export default class OpenAIGraderProvider {
  constructor(options = {}) {
    this.providerId = options.id || "skill-eval-grader";
    this.config = options.config || {};
  }

  id() {
    return this.providerId;
  }

  async callApi(prompt) {
    const providerName = resolveProviderName(this.config, {
      providerEnvKey: "EVAL_GRADER_PROVIDER",
    });
    const transport = getTransport(providerName);

    const { output, tokenUsage } = await transport.completeText({
      config: this.config,
      prompt,
    });

    return {
      output,
      tokenUsage,
    };
  }
}
