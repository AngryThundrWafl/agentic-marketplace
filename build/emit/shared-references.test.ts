import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadSharedReferences, materializeSharedReferences } from "./shared-references.ts";
import { createTempDirTracker, REPO_ROOT } from "../../tests/helpers/test-utils.ts";

const temp = createTempDirTracker();

afterEach(() => {
  temp.cleanup();
});

function setupSharedRefsFixture(sharedReferences: unknown): {
  pluginDir: string;
  outRoot: string;
  skillsOut: string;
} {
  const pluginDir = temp.makeTempDir("shared-refs-plugin-");
  const outRoot = temp.makeTempDir("shared-refs-out-");
  const skillsOut = path.join(outRoot, "skills");

  fs.mkdirSync(path.join(pluginDir, "references"), { recursive: true });
  fs.mkdirSync(path.join(pluginDir, "agent-plugin/skills/alpha"), { recursive: true });
  fs.mkdirSync(path.join(pluginDir, "agent-plugin/skills/beta"), { recursive: true });
  fs.writeFileSync(path.join(pluginDir, "references/guide.md"), "# Guide\n");
  fs.writeFileSync(
    path.join(pluginDir, "meta.json"),
    JSON.stringify({ sharedReferences }),
  );
  fs.cpSync(path.join(pluginDir, "agent-plugin/skills"), skillsOut, { recursive: true });
  return { pluginDir, outRoot, skillsOut };
}

describe("shared-references and self-contained prompt-engineering pack", () => {
  it("keeps prompt-engineering self-contained inside agent-plugin/skills/prompt-creator/references/pack without duplication", () => {
    const pluginDir = path.join(REPO_ROOT, "plugins/prompt-engineering");
    const promptPack = path.join(pluginDir, "agent-plugin/skills/prompt-creator/references/pack");
    const skillPack = path.join(pluginDir, "agent-plugin/skills/skill-creator/references/pack");

    expect(fs.existsSync(path.join(pluginDir, "references"))).toBe(false);
    expect(fs.existsSync(path.join(promptPack, "gemini/core.md"))).toBe(true);
    expect(fs.existsSync(skillPack)).toBe(false);

    const promptSkillMd = fs.readFileSync(
      path.join(pluginDir, "agent-plugin/skills/prompt-creator/SKILL.md"),
      "utf8",
    );
    const skillCreatorMd = fs.readFileSync(
      path.join(pluginDir, "agent-plugin/skills/skill-creator/SKILL.md"),
      "utf8",
    );
    expect(promptSkillMd).toContain("(references/pack/gemini/core.md)");
    expect(skillCreatorMd).toContain("(../prompt-creator/references/pack/gemini/core.md)");
  });

  it("supports per-skill materialization for fixture plugins declaring sharedReferences", () => {
    const { pluginDir, outRoot, skillsOut } = setupSharedRefsFixture([
      {
        source: "references",
        targets: ["skills/alpha/references/pack", "skills/beta/references/pack"],
      },
    ]);

    materializeSharedReferences(pluginDir, skillsOut);

    expect(fs.readFileSync(path.join(skillsOut, "alpha/references/pack/guide.md"), "utf8")).toBe("# Guide\n");
    expect(fs.readFileSync(path.join(skillsOut, "beta/references/pack/guide.md"), "utf8")).toBe("# Guide\n");
    expect(fs.existsSync(path.join(outRoot, "references"))).toBe(false);
  });

  it("materializes a single sharedDir copy and rewrites standard and angle-bracket SKILL.md links", () => {
    const { pluginDir, outRoot, skillsOut } = setupSharedRefsFixture([
      {
        source: "references",
        targets: ["skills/alpha/references/pack", "skills/beta/references/pack"],
        sharedDir: "references/pack",
      },
    ]);

    fs.writeFileSync(
      path.join(skillsOut, "alpha/SKILL.md"),
      [
        "---",
        "name: alpha",
        "description: Alpha skill.",
        "---",
        "",
        "See [Guide](references/pack/guide.md) and [Spaced](<references/pack/my guide.md>).",
        "Also [references/pack/guide.md](references/pack/guide.md) and [Other](other/file.md).",
        "",
      ].join("\n"),
    );
    // beta has no SKILL.md -> rewriteSkillReferenceLinks is a safe no-op

    materializeSharedReferences(pluginDir, skillsOut);

    expect(fs.readFileSync(path.join(outRoot, "references/pack/guide.md"), "utf8")).toBe("# Guide\n");
    expect(fs.existsSync(path.join(skillsOut, "alpha/references/pack"))).toBe(false);
    expect(fs.existsSync(path.join(skillsOut, "beta/references/pack"))).toBe(false);

    const alphaMd = fs.readFileSync(path.join(skillsOut, "alpha/SKILL.md"), "utf8");
    expect(alphaMd).toContain("[Guide](../../references/pack/guide.md)");
    expect(alphaMd).toContain("[Spaced](<../../references/pack/my guide.md>)");
    expect(alphaMd).toContain("[../../references/pack/guide.md](../../references/pack/guide.md)");
    expect(alphaMd).toContain("[Other](other/file.md)");
  });

  it("returns empty mappings and no-ops when meta.json is absent", () => {
    const pluginDir = temp.makeTempDir("shared-refs-no-meta-");
    const outRoot = temp.makeTempDir("shared-refs-no-meta-out-");
    const skillsOut = path.join(outRoot, "skills");
    fs.mkdirSync(skillsOut, { recursive: true });

    expect(loadSharedReferences(pluginDir)).toEqual([]);
    expect(() => materializeSharedReferences(pluginDir, skillsOut)).not.toThrow();
    expect(fs.readdirSync(outRoot)).toEqual(["skills"]);
  });

  it("rejects invalid sharedDir targets without a slash separator", () => {
    const { pluginDir, skillsOut } = setupSharedRefsFixture([
      {
        source: "references",
        targets: ["alpha"],
        sharedDir: "references/pack",
      },
    ]);

    expect(() => materializeSharedReferences(pluginDir, skillsOut)).toThrow(
      /Invalid shared references target path: alpha/,
    );
  });

  it("rejects missing source directories and path traversal in source, sharedDir, and targets", () => {
    const missingSrc = setupSharedRefsFixture([
      { source: "references/missing", targets: ["skills/alpha/references/pack"] },
    ]);
    expect(() => materializeSharedReferences(missingSrc.pluginDir, missingSrc.skillsOut)).toThrow(
      /Shared references source directory missing/,
    );

    const traversalSource = setupSharedRefsFixture([
      { source: "../outside", targets: ["skills/alpha/references/pack"] },
    ]);
    expect(() => materializeSharedReferences(traversalSource.pluginDir, traversalSource.skillsOut)).toThrow(
      /Suspicious shared references source path/,
    );

    const traversalSharedDir = setupSharedRefsFixture([
      {
        source: "references",
        targets: ["skills/alpha/references/pack"],
        sharedDir: "../outside",
      },
    ]);
    expect(() => materializeSharedReferences(traversalSharedDir.pluginDir, traversalSharedDir.skillsOut)).toThrow(
      /Suspicious shared references sharedDir path/,
    );

    const traversalTarget = setupSharedRefsFixture([
      {
        source: "references",
        targets: ["skills/alpha/references/../../escape"],
      },
    ]);
    expect(() => materializeSharedReferences(traversalTarget.pluginDir, traversalTarget.skillsOut)).toThrow(
      /Suspicious shared references target path/,
    );
  });

  it("rejects symlink escapes on both srcDir and destDir", () => {
    const outsideDir = temp.makeTempDir("shared-refs-outside-");
    fs.writeFileSync(path.join(outsideDir, "secret.md"), "# Secret\n");

    // 1. Symlink escape on srcDir
    const srcEscape = setupSharedRefsFixture([
      { source: "linked-refs", targets: ["skills/alpha/references/pack"] },
    ]);
    fs.symlinkSync(outsideDir, path.join(srcEscape.pluginDir, "linked-refs"));
    expect(() => materializeSharedReferences(srcEscape.pluginDir, srcEscape.skillsOut)).toThrow(
      /Shared references source path resolves outside plugin root/,
    );

    // 2. Symlink escape on destDir (per-skill target resolving outside skillsRoot)
    const destEscape = setupSharedRefsFixture([
      { source: "references", targets: ["skills/alpha/references/pack"] },
    ]);
    fs.mkdirSync(path.join(destEscape.skillsOut, "alpha/references"), { recursive: true });
    fs.symlinkSync(outsideDir, path.join(destEscape.skillsOut, "alpha/references/pack"));
    expect(() => materializeSharedReferences(destEscape.pluginDir, destEscape.skillsOut)).toThrow(
      /Shared references destination resolves outside skills root/,
    );

    // 3. Symlink escape on destDir parent (sharedDir target parent resolving outside sharedBase)
    const sharedParentEscape = setupSharedRefsFixture([
      {
        source: "references",
        targets: ["skills/alpha/references/pack"],
        sharedDir: "linked-base/pack",
      },
    ]);
    fs.symlinkSync(outsideDir, path.join(sharedParentEscape.outRoot, "linked-base"));
    expect(() =>
      materializeSharedReferences(sharedParentEscape.pluginDir, sharedParentEscape.skillsOut),
    ).toThrow(/Shared references destination parent resolves outside shared base/);
  });
});
