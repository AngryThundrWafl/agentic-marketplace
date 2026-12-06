import { describe, expect, it } from "vitest";
import { buildSandboxDockerArgs } from "./runner.ts";

describe("OCI sandbox runner", () => {
  it("constructs rootless OCI sandbox args in exact order with all security and mount flags", () => {
    const args = buildSandboxDockerArgs("/tmp/plugin-dist", ["node", "--version"]);
    expect(args).toEqual([
      "run",
      "--rm",
      "--read-only",
      "--tmpfs",
      "/tmp:rw,noexec,nosuid,size=64m",
      "--cpus=1",
      "--memory=1g",
      "--cap-drop=ALL",
      "--security-opt=no-new-privileges:true",
      "--network=none",
      "-v",
      "/tmp/plugin-dist:/workspace:ro",
      "-w",
      "/workspace",
      "node:22-bookworm-slim",
      "node",
      "--version",
    ]);
    expect(args.some((arg) => arg.startsWith("--stop-timeout"))).toBe(false);
  });

  it("supports custom image, resource limits, allowNetwork, and positive integer timeoutSeconds", () => {
    const args = buildSandboxDockerArgs(
      "/srv/dist",
      ["sh", "-c", "echo ok"],
      {
        image: "alpine:3.20",
        cpus: "2.5",
        memory: "512m",
        timeoutSeconds: 45,
        allowNetwork: true,
      },
    );

    expect(args).toEqual([
      "run",
      "--rm",
      "--read-only",
      "--tmpfs",
      "/tmp:rw,noexec,nosuid,size=64m",
      "--cpus=2.5",
      "--memory=512m",
      "--cap-drop=ALL",
      "--security-opt=no-new-privileges:true",
      "--stop-timeout=45",
      "-v",
      "/srv/dist:/workspace:ro",
      "-w",
      "/workspace",
      "alpine:3.20",
      "sh",
      "-c",
      "echo ok",
    ]);
  });

  it("rejects non-positive, fractional, NaN, and infinite timeoutSeconds", () => {
    for (const invalid of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() =>
        buildSandboxDockerArgs("/tmp/plugin-dist", ["node", "--version"], { timeoutSeconds: invalid }),
      ).toThrow(/timeoutSeconds/);
    }
  });
});
