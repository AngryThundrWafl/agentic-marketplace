import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CopilotCliAdapter } from "./github.copilot.cli/index.ts";
import { normalizePlugin } from "../model/normalize.ts";
import {
  createTempDirTracker,
  getTestRegistry,
  getTestValidators,
} from "../../tests/helpers/test-utils.ts";

const validators = getTestValidators();
const registry = getTestRegistry();
const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("BaseHarnessAdapter skill link verification", () => {
  it("accepts titled, angle-bracketed, and fenced-code example links while rejecting broken links", async () => {
    const pluginDir = temp.makeTempDir("link-verify-src-");
    const outDir = temp.makeTempDir("link-verify-out-");

    fs.mkdirSync(path.join(pluginDir, "agent-plugin/skills/demo/references"), { recursive: true });
    fs.writeFileSync(
      path.join(pluginDir, "agent-plugin/plugin.json"),
      JSON.stringify({
        $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
        name: "link-demo",
        version: "1.0.0",
      }),
    );
    fs.writeFileSync(path.join(pluginDir, "agent-plugin/skills/demo/references/guide.md"), "# Guide\n");
    fs.writeFileSync(
      path.join(pluginDir, "agent-plugin/skills/demo/SKILL.md"),
      [
        "---",
        "name: demo",
        "description: Demo skill for link parsing.",
        "---",
        "",
        'Read [Guide](references/guide.md "Guide Title") and [Angle](<references/guide.md>).',
        "Inline `[Example](references/does-not-exist.md)`.",
        "",
        "```markdown",
        "[FencedExample](references/also-missing.md)",
        "```",
        "",
      ].join("\n"),
    );
    fs.writeFileSync(
      path.join(pluginDir, "meta.json"),
      JSON.stringify({
        targets: [{ id: "github.copilot.cli", packageFormat: "agent-plugins-1.0" }],
        components: [
          {
            id: "link-demo:skill:demo",
            source: "agent-plugin/skills/demo/SKILL.md",
            optional: false,
            translations: { "github.copilot.cli": "exact" },
          },
        ],
      }),
    );

    const adapter = new CopilotCliAdapter("working-tree", validators);
    const plugin = normalizePlugin(pluginDir, validators);
    const plan = adapter.plan(plugin, plugin.targets[0]!, registry);
    await adapter.emit(plan, pluginDir, outDir);

    const okRes = await adapter.verify(outDir);
    expect(okRes.errors).toEqual([]);
    expect(okRes.ok).toBe(true);

    // Now inject an actual broken link into emitted SKILL.md and confirm verify() fails
    const emittedSkillMd = path.join(outDir, "skills/demo/SKILL.md");
    fs.appendFileSync(emittedSkillMd, "\nBroken [Missing](references/missing.md).\n");
    const badRes = await adapter.verify(outDir);
    expect(badRes.ok).toBe(false);
    expect(badRes.errors.some((e) => e.includes("references/missing.md"))).toBe(true);
  });
});
