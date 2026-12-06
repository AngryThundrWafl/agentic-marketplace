import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { emitCanonicalForClaude } from "./canonical.ts";
import { createTempDirTracker } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

describe("canonical translation emitter for Claude Code", () => {
  it("copies all four canonical/* directories in deterministic order", () => {
    const pluginDir = temp.makeTempDir("canonical-src-");
    const outDir = temp.makeTempDir("canonical-out-");

    for (const [sub, file, content] of [
      ["agents", "reviewer.md", "# Reviewer\n"],
      ["commands", "deploy.md", "# Deploy\n"],
      ["rules", "nested/style.md", "# Style\n"],
      ["hooks", "hooks.json", "{}\n"],
    ] as const) {
      const full = path.join(pluginDir, "canonical", sub, file);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content);
    }

    const emitted = emitCanonicalForClaude(pluginDir, outDir);
    expect(emitted).toEqual(["agents", "commands", "rules", "hooks"]);

    expect(fs.readFileSync(path.join(outDir, "agents/reviewer.md"), "utf8")).toBe("# Reviewer\n");
    expect(fs.readFileSync(path.join(outDir, "commands/deploy.md"), "utf8")).toBe("# Deploy\n");
    expect(fs.readFileSync(path.join(outDir, "rules/nested/style.md"), "utf8")).toBe("# Style\n");
    expect(fs.readFileSync(path.join(outDir, "hooks/hooks.json"), "utf8")).toBe("{}\n");
  });

  it("returns empty array when canonical dirs are absent and preserves order for partial subsets", () => {
    const emptyPluginDir = temp.makeTempDir("canonical-empty-");
    const emptyOutDir = temp.makeTempDir("canonical-empty-out-");
    expect(emitCanonicalForClaude(emptyPluginDir, emptyOutDir)).toEqual([]);

    const partialPluginDir = temp.makeTempDir("canonical-partial-");
    const partialOutDir = temp.makeTempDir("canonical-partial-out-");
    fs.mkdirSync(path.join(partialPluginDir, "canonical/hooks"), { recursive: true });
    fs.writeFileSync(path.join(partialPluginDir, "canonical/hooks/pre.sh"), "echo ok\n");
    fs.mkdirSync(path.join(partialPluginDir, "canonical/commands"), { recursive: true });
    fs.writeFileSync(path.join(partialPluginDir, "canonical/commands/check.md"), "# Check\n");

    expect(emitCanonicalForClaude(partialPluginDir, partialOutDir)).toEqual(["commands", "hooks"]);
    expect(fs.existsSync(path.join(partialOutDir, "agents"))).toBe(false);
    expect(fs.existsSync(path.join(partialOutDir, "rules"))).toBe(false);
  });

  it("rejects canonical source symlinks resolving outside plugin root", () => {
    const outsideDir = temp.makeTempDir("canonical-outside-src-");
    fs.writeFileSync(path.join(outsideDir, "secret.md"), "outside");

    const pluginDir = temp.makeTempDir("canonical-esc-src-");
    const outDir = temp.makeTempDir("canonical-esc-out-");
    fs.mkdirSync(path.join(pluginDir, "canonical"), { recursive: true });
    fs.symlinkSync(outsideDir, path.join(pluginDir, "canonical/agents"), "dir");

    expect(() => emitCanonicalForClaude(pluginDir, outDir)).toThrow(
      /Canonical source path resolves outside plugin root/,
    );
    expect(fs.existsSync(path.join(outDir, "agents"))).toBe(false);
  });

  it("rejects canonical destination symlinks resolving outside output root", () => {
    const outsideDir = temp.makeTempDir("canonical-outside-dest-");
    const pluginDir = temp.makeTempDir("canonical-src-ok-");
    const outDir = temp.makeTempDir("canonical-esc-dest-");

    fs.mkdirSync(path.join(pluginDir, "canonical/rules"), { recursive: true });
    fs.writeFileSync(path.join(pluginDir, "canonical/rules/rule.md"), "# Rule\n");
    fs.symlinkSync(outsideDir, path.join(outDir, "rules"), "dir");

    expect(() => emitCanonicalForClaude(pluginDir, outDir)).toThrow(
      /Canonical destination path resolves outside output root/,
    );
    expect(fs.existsSync(path.join(outsideDir, "rule.md"))).toBe(false);
  });
});
