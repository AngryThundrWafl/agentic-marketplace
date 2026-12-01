import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isEvidenceStale } from "../build/capabilities/registry.ts";
import { normalizePlugin } from "../build/model/normalize.ts";
import {
  createTempDirTracker,
  getTestRegistry,
  getTestValidators,
  readPluginVersion,
  REPO_ROOT,
} from "./helpers/test-utils.ts";

const validators = getTestValidators();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("capability registry and NormalizedPlugin model", () => {
  it("loads capabilities/harnesses.yaml, features.yaml, and validates all evidence files", () => {
    const registry = getTestRegistry();
    expect(registry.harnesses.length).toBeGreaterThanOrEqual(4);
    expect(registry.evidence.length).toBeGreaterThanOrEqual(4);
    expect(registry.staleEvidence).toEqual([]);

    const copilot = registry.evidence.find((e) => e.targetId === "github.copilot.cli");
    expect(copilot?.status).toBe("standard");
    expect(copilot?.testedRuntimeVersion).toBe("1.0.114");
  });

  it("flags capability evidence older than 90 days as stale", () => {
    expect(isEvidenceStale("2026-08-01", new Date("2026-11-25T00:00:00Z"))).toBe(true);
    expect(isEvidenceStale("2026-11-25", new Date("2026-11-25T00:00:00Z"))).toBe(false);
  });

  it("normalizes dockhand-gitops and prompt-engineering into typed NormalizedPlugin models", () => {
    const dockhand = normalizePlugin(path.join(REPO_ROOT, "plugins/dockhand-gitops"), validators);
    expect(dockhand.name).toBe("dockhand-gitops");
    expect(dockhand.version).toBe(readPluginVersion("dockhand-gitops"));
    expect(dockhand.secrets.map((s) => s.name)).toEqual(["DOCKHAND_MCP_URL", "DOCKHAND_MCP_AUTH_TOKEN"]);
    expect(dockhand.components.some((c) => c.id === "dockhand-gitops:skill:dockhand-gitops")).toBe(true);

    const promptEng = normalizePlugin(path.join(REPO_ROOT, "plugins/prompt-engineering"), validators);
    expect(promptEng.name).toBe("prompt-engineering");
    expect(promptEng.version).toBe(readPluginVersion("prompt-engineering"));
    expect(promptEng.components.filter((c) => c.type === "skill")).toHaveLength(2);
  });

  it("fails closed when an override file is not declared in meta.json", () => {
    const dir = temp.makeTempDir("phase3-unlisted-");
    fs.cpSync(path.join(REPO_ROOT, "tests/fixtures/validation/valid-minimal"), dir, { recursive: true });
    fs.mkdirSync(path.join(dir, "overrides/github.copilot.cli"), { recursive: true });
    fs.writeFileSync(path.join(dir, "overrides/github.copilot.cli/extra.json"), "{}");

    expect(() => normalizePlugin(dir, validators)).toThrow(/Unlisted component/);
  });
});
