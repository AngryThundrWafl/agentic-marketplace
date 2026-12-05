import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PiPackageAdapter } from "./index.ts";
import {
  assertDeterministicEmission,
  createTempDirTracker,
  getTestValidators,
} from "../../../tests/helpers/test-utils.ts";

const validators = getTestValidators();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("earendil.pi.package adapter", () => {
  it("emits reproducible, verified Pi packages for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new PiPackageAdapter("working-tree", validators);
    const outRoot1 = temp.makeTempDir("pi-dist1-");
    const outRoot2 = temp.makeTempDir("pi-dist2-");

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      const { out1, plan } = await assertDeterministicEmission(adapter, pluginName, outRoot1, outRoot2);

      if (pluginName === "dockhand-gitops") {
        expect(plan.securityWarnings.some((w) => w.includes("DOCKHAND_MCP_URL"))).toBe(true);
      }

      const pkg = JSON.parse(fs.readFileSync(path.join(out1, "package.json"), "utf8")) as {
        name: string;
        keywords: string[];
        files: string[];
        pi: { skills: string[]; extensions?: string[] };
      };
      expect(pkg.name).toBe(`@angrythundrwafl/${pluginName}`);
      expect(pkg.keywords).toContain("pi-package");
      expect(pkg.pi.skills).toEqual(["./skills"]);
      if (pluginName === "prompt-engineering") {
        expect(pkg.files).toContain("skills");
        expect(fs.existsSync(path.join(out1, "skills/prompt-creator/references/pack/gemini/core.md"))).toBe(true);
      }
      if (pluginName === "dockhand-gitops") {
        expect(pkg.pi.extensions).toEqual(["./extensions"]);
        expect(fs.existsSync(path.join(out1, "extensions/index.js"))).toBe(true);
        const piServers = JSON.parse(
          fs.readFileSync(path.join(out1, "extensions/mcp-servers.json"), "utf8"),
        ) as { mcpServers: { dockhand: { enabledTools: string[]; timeoutSeconds: number } } };
        expect(piServers.mcpServers.dockhand.enabledTools).toHaveLength(38);
        expect(piServers.mcpServers.dockhand.timeoutSeconds).toBe(60);
      }
    }
  });
});
