import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isEvidenceStale, loadCapabilityRegistry } from "./registry.ts";
import { createTempDirTracker, getTestRegistry, getTestValidators } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

function createTempCapabilityRepo(opts: {
  featuresYaml: string;
  evidenceFiles?: Record<string, unknown>;
}): string {
  const root = temp.makeTempDir("cap-registry-");
  const capRoot = path.join(root, "capabilities");
  fs.mkdirSync(capRoot, { recursive: true });
  fs.writeFileSync(
    path.join(capRoot, "harnesses.yaml"),
    [
      "harnesses:",
      "  - id: github.copilot.cli",
      "    vendor: GitHub",
      "    product: Copilot CLI",
      "    surface: cli",
      "    reverseDomainNamespace: com.github.copilot",
      "    documentationUrl: https://docs.github.com/en/copilot/reference/plugin-and-marketplace-reference",
      "    packageFormats:",
      "      - agent-plugins-1.0",
    ].join("\n"),
  );
  fs.writeFileSync(path.join(capRoot, "features.yaml"), opts.featuresYaml);

  if (opts.evidenceFiles) {
    const evidenceDir = path.join(capRoot, "evidence");
    fs.mkdirSync(evidenceDir, { recursive: true });
    for (const [filename, data] of Object.entries(opts.evidenceFiles)) {
      fs.writeFileSync(path.join(evidenceDir, filename), JSON.stringify(data, null, 2));
    }
  }

  return root;
}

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

  it("validates capability evidence schema including status unknown and rejects invalid entries", () => {
    const { capability } = getTestValidators();
    const baseRecord = {
      targetId: "github.copilot.cli",
      featureId: "agent-plugins-1.0",
      status: "unknown",
      mechanism: "unverified",
      documentationUrl: "https://docs.github.com/en/copilot/reference/plugin-and-marketplace-reference",
      lastVerifiedDate: "2026-11-25",
      testedRuntimeVersion: "0.0.0-unverified",
    };
    expect(capability(baseRecord)).toBe(true);
    expect(capability({ ...baseRecord, status: "bogus" })).toBe(false);
    expect(capability({ ...baseRecord, testedRuntimeVersion: "latest" })).toBe(false);
  });

  it("flags capability evidence older than 90 days as stale at the exact 90-day boundary", () => {
    const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;
    const verifiedAt = Date.parse("2026-08-27T00:00:00Z");

    expect(isEvidenceStale("2026-08-27", new Date(verifiedAt + ninetyDaysMs))).toBe(false);
    expect(isEvidenceStale("2026-08-27", new Date(verifiedAt + ninetyDaysMs + 1))).toBe(true);
    expect(isEvidenceStale("2026-08-01", new Date("2026-11-25T00:00:00Z"))).toBe(true);
    expect(isEvidenceStale("2026-11-25", new Date("2026-11-25T00:00:00Z"))).toBe(false);
  });

  it("treats empty or unparseable evidence dates as stale", () => {
    const now = new Date("2026-11-25T00:00:00Z");
    expect(isEvidenceStale("", now)).toBe(true);
    expect(isEvidenceStale("not-a-date", now)).toBe(true);
    expect(isEvidenceStale("2026-13-45", now)).toBe(true);
  });

  it("rejects invalid status values in features.yaml", () => {
    const { capability } = getTestValidators();
    const repo = createTempCapabilityRepo({
      featuresYaml: [
        "targets:",
        "  github.copilot.cli:",
        "    agentPlugins10: invalid-status",
        "    budgets:",
        "      skillDescriptionMaxChars: 1024",
      ].join("\n"),
    });

    expect(() => loadCapabilityRegistry(repo, capability, new Date("2026-11-25T00:00:00Z"))).toThrow(
      /Invalid capability status "invalid-status" for github\.copilot\.cli\.agentPlugins10/,
    );
  });

  it("rejects invalid capability evidence JSON files against capability schema", () => {
    const { capability } = getTestValidators();
    const repo = createTempCapabilityRepo({
      featuresYaml: [
        "targets:",
        "  github.copilot.cli:",
        "    agentPlugins10: standard",
      ].join("\n"),
      evidenceFiles: {
        "bad.json": {
          targetId: "github.copilot.cli",
          featureId: "agent-plugins-1.0",
          status: "standard",
          mechanism: "CLI test",
          documentationUrl: "https://docs.github.com/",
          lastVerifiedDate: "2026-11-25",
          testedRuntimeVersion: "latest",
        },
      },
    });

    expect(() => loadCapabilityRegistry(repo, capability, new Date("2026-11-25T00:00:00Z"))).toThrow(
      /Invalid capability evidence file bad\.json/,
    );
  });

  it("populates staleEvidence for evidence older than 90 days and handles missing evidence dir", () => {
    const { capability } = getTestValidators();
    const validFeatures = [
      "targets:",
      "  github.copilot.cli:",
      "    agentPlugins10: standard",
    ].join("\n");

    const noEvidenceRepo = createTempCapabilityRepo({ featuresYaml: validFeatures });
    const noEvidenceReg = loadCapabilityRegistry(noEvidenceRepo, capability, new Date("2026-11-25T00:00:00Z"));
    expect(noEvidenceReg.evidence).toEqual([]);
    expect(noEvidenceReg.staleEvidence).toEqual([]);

    const repoWithStale = createTempCapabilityRepo({
      featuresYaml: validFeatures,
      evidenceFiles: {
        "fresh.json": {
          targetId: "github.copilot.cli",
          featureId: "agent-plugins-1.0",
          status: "standard",
          mechanism: "CLI test",
          documentationUrl: "https://docs.github.com/",
          lastVerifiedDate: "2026-11-20",
          testedRuntimeVersion: "1.0.114",
        },
        "stale.json": {
          targetId: "github.copilot.cli",
          featureId: "agent-skills",
          status: "standard",
          mechanism: "CLI test",
          documentationUrl: "https://docs.github.com/",
          lastVerifiedDate: "2026-08-01",
          testedRuntimeVersion: "1.0.100",
        },
      },
    });

    const reg = loadCapabilityRegistry(repoWithStale, capability, new Date("2026-11-25T00:00:00Z"));
    expect(reg.evidence).toHaveLength(2);
    expect(reg.staleEvidence.map((e) => e.featureId)).toEqual(["agent-skills"]);
  });
});
