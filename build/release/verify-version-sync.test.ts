import { describe, expect, it } from "vitest";
import { parsePluginTag, verifyAllPluginsVersionSync, verifyPluginVersionSync } from "./verify-version-sync.ts";
import { readPluginVersion, REPO_ROOT } from "../../tests/helpers/test-utils.ts";

describe("verify-version-sync", () => {
  it("validates plugin release tags and synchronized versions across repo files", () => {
    const dockhandVersion = readPluginVersion("dockhand-gitops");
    const promptVersion = readPluginVersion("prompt-engineering");

    expect(parsePluginTag(`dockhand-gitops@v${dockhandVersion}`)).toEqual({
      plugin: "dockhand-gitops",
      version: dockhandVersion,
      isPrerelease: false,
    });
    expect(parsePluginTag("prompt-engineering@v1.9.0-beta.1")).toEqual({
      plugin: "prompt-engineering",
      version: "1.9.0-beta.1",
      isPrerelease: true,
    });
    expect(() => parsePluginTag("invalid-tag")).toThrow();

    expect(verifyPluginVersionSync("dockhand-gitops", dockhandVersion, REPO_ROOT)).toEqual({ ok: true, errors: [] });
    expect(verifyPluginVersionSync("prompt-engineering", promptVersion, REPO_ROOT)).toEqual({ ok: true, errors: [] });
    expect(verifyAllPluginsVersionSync(REPO_ROOT)).toEqual({ ok: true, errors: [] });

    const mismatch = verifyPluginVersionSync("dockhand-gitops", "9.9.9", REPO_ROOT);
    expect(mismatch.ok).toBe(false);
    expect(mismatch.errors.length).toBeGreaterThanOrEqual(3);
  });
});
