import http from "node:http";

export const EVAL_ENV_KEYS = [
  "EVAL_PROVIDER",
  "EVAL_GRADER_PROVIDER",
  "EVAL_MODEL",
  "EVAL_GRADER_MODEL",
  "EVAL_MAX_TURNS",
  "EVAL_TEMPERATURE",
  "OPENAI_BASE_URL",
  "OPENAI_API_KEY",
  "OPENAI_MODEL",
  "OPENAI_TEMPERATURE",
  "OPENAI_TIMEOUT_MS",
  "OMLX_URL",
  "OMLX_API_KEY",
  "OMLX_MODEL",
  "ANTHROPIC_BASE_URL",
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_MODEL",
  "COPILOT_MODEL",
  "COPILOT_GRADER_MODEL",
] as const;

export interface CleanupTracker {
  add(fn: () => Promise<void> | void): void;
  runAll(): Promise<void>;
}

export function createCleanupTracker(): CleanupTracker {
  const cleanups: Array<() => Promise<void> | void> = [];
  return {
    add(fn) {
      cleanups.push(fn);
    },
    async runAll() {
      const errors: unknown[] = [];
      while (cleanups.length > 0) {
        const fn = cleanups.pop();
        if (!fn) continue;
        try {
          await fn();
        } catch (err) {
          errors.push(err);
        }
      }
      if (errors.length === 1) throw errors[0];
      if (errors.length > 1) {
        throw new AggregateError(errors, "Cleanup errors");
      }
    },
  };
}

export async function startStubHttpServer(
  handler: http.RequestListener,
  cleanups?: CleanupTracker,
): Promise<{ server: http.Server; port: number; baseUrl: string; close: () => Promise<void> }> {
  const server = http.createServer(handler);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  const close = () =>
    new Promise<void>((resolve, reject) => {
      if (!server.listening) {
        resolve();
        return;
      }
      server.close((err) => (err ? reject(err) : resolve()));
    });
  cleanups?.add(close);
  return { server, port, baseUrl: `http://127.0.0.1:${port}`, close };
}

export function snapshotAndClearEvalEnv(
  keys: readonly string[] = EVAL_ENV_KEYS,
): () => void {
  const saved = new Map<string, string | undefined>();
  for (const key of keys) {
    saved.set(key, process.env[key]);
    delete process.env[key];
  }
  return () => {
    for (const [key, value] of saved.entries()) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  };
}
