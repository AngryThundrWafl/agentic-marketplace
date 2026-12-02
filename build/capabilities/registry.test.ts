import { describe, expect, it } from "vitest";
import { isEvidenceStale } from "./registry.ts";
import { getTestRegistry } from "../../tests/helpers/test-utils.ts";

describe("capability registry", () => {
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
});
