import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["build/**/*.test.ts", "tests/**/*.test.ts"],
    exclude: ["node_modules", "dist", "plugins/*/evals/**", "evals/**"],
  },
});
