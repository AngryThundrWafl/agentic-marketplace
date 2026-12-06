import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { sha256File, type ContentHashManifest } from "../emit/manifest.ts";
import { generateCycloneDxSbom, writeReleaseBundle, type CycloneDxBom } from "./sbom.ts";
import { createTempDirTracker } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

function sha256(content: string): string {
  return crypto.createHash("sha256").update(content).digest("hex");
}

function makeManifest(outputs: Record<string, string>): ContentHashManifest {
  return {
    plugin: "demo-plugin",
    version: "1.2.3",
    target: "github.copilot.cli",
    adapterVersion: "0.1.0",
    capabilityRegistryVersion: "working-tree",
    inputs: { "agent-plugin/plugin.json": sha256("{}") },
    outputs,
  };
}

describe("CycloneDX SBOM and release bundle generation", () => {
  it("generates deterministic CycloneDX 1.6 bom.cdx.json with sorted file components", () => {
    const outDir = temp.makeTempDir("sbom-bom-");
    const manifest = makeManifest({
      "skills/main/SKILL.md": sha256("skill"),
      "plugin.json": sha256("plugin"),
    });

    const bomPath = generateCycloneDxSbom(outDir, manifest);
    expect(bomPath).toBe(path.join(outDir, "bom.cdx.json"));

    const bom = JSON.parse(fs.readFileSync(bomPath, "utf8")) as CycloneDxBom;
    expect(bom).toEqual({
      bomFormat: "CycloneDX",
      specVersion: "1.6",
      version: 1,
      metadata: {
        component: {
          type: "application",
          name: "demo-plugin-github.copilot.cli",
          version: "1.2.3",
        },
      },
      components: [
        {
          type: "file",
          name: "plugin.json",
          hashes: [{ alg: "SHA-256", content: sha256("plugin") }],
        },
        {
          type: "file",
          name: "skills/main/SKILL.md",
          hashes: [{ alg: "SHA-256", content: sha256("skill") }],
        },
      ],
    });
  });

  it("writes bom.cdx.json, SHA256SUMS, and provenance.json including manifest.json when present", () => {
    const outDir = temp.makeTempDir("sbom-bundle-");
    const manifestPath = path.join(outDir, "manifest.json");
    fs.writeFileSync(manifestPath, '{"plugin":"demo-plugin"}\n');

    const manifest = makeManifest({
      "skills/z/SKILL.md": "1111",
      "a.txt": "2222",
    });

    const { bomPath, checksumsPath, provenancePath } = writeReleaseBundle(outDir, manifest, "lockhash-abc");
    const bomHash = sha256File(bomPath);
    const manifestHash = sha256File(manifestPath);

    const checksumsRaw = fs.readFileSync(checksumsPath, "utf8");
    expect(checksumsRaw).toBe(
      [
        "2222  a.txt",
        `${bomHash}  bom.cdx.json`,
        `${manifestHash}  manifest.json`,
        "1111  skills/z/SKILL.md",
        "",
      ].join("\n"),
    );

    const provenance = JSON.parse(fs.readFileSync(provenancePath, "utf8")) as Record<string, unknown>;
    expect(provenance).toEqual({
      plugin: "demo-plugin",
      version: "1.2.3",
      target: "github.copilot.cli",
      adapterVersion: "0.1.0",
      capabilityRegistryVersion: "working-tree",
      lockfileSha256: "lockhash-abc",
      sbomFormat: "CycloneDX 1.6 JSON",
      signing: {
        mechanism: "sigstore-cosign-keyless-oidc",
        verifyCommand: "cosign verify-blob --bundle SHA256SUMS.bundle SHA256SUMS",
      },
      artifacts: {
        "a.txt": "2222",
        "bom.cdx.json": bomHash,
        "manifest.json": manifestHash,
        "skills/z/SKILL.md": "1111",
      },
    });
  });

  it("omits manifest.json from SHA256SUMS and provenance artifacts when manifest.json does not exist on disk", () => {
    const outDir = temp.makeTempDir("sbom-nomani-");
    const manifest = makeManifest({ "plugin.json": "abcd" });

    const { bomPath, checksumsPath, provenancePath } = writeReleaseBundle(outDir, manifest, "lock-123");
    const bomHash = sha256File(bomPath);

    expect(fs.readFileSync(checksumsPath, "utf8")).toBe(
      [`${bomHash}  bom.cdx.json`, "abcd  plugin.json", ""].join("\n"),
    );

    const provenance = JSON.parse(fs.readFileSync(provenancePath, "utf8")) as {
      artifacts: Record<string, string>;
    };
    expect(provenance.artifacts).toEqual({
      "bom.cdx.json": bomHash,
      "plugin.json": "abcd",
    });
  });
});
