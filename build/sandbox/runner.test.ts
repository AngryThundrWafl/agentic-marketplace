import { describe, expect, it } from "vitest";
import { buildSandboxDockerArgs } from "./runner.ts";

describe("OCI sandbox runner", () => {
  it("constructs rootless OCI sandbox args with --network=none, --read-only, CPU, memory, and stop-timeout limits", () => {
    const args = buildSandboxDockerArgs("/tmp/plugin-dist", ["node", "--version"]);
    expect(args).toContain("--network=none");
    expect(args).toContain("--read-only");
    expect(args).toContain("--cpus=1");
    expect(args).toContain("--memory=1g");
    expect(args).toContain("node:22-bookworm-slim");

    const timedArgs = buildSandboxDockerArgs("/tmp/plugin-dist", ["node", "--version"], { timeoutSeconds: 45 });
    expect(timedArgs).toContain("--stop-timeout=45");

    expect(() =>
      buildSandboxDockerArgs("/tmp/plugin-dist", ["node", "--version"], { timeoutSeconds: 0 }),
    ).toThrow(/timeoutSeconds/);
  });
});
