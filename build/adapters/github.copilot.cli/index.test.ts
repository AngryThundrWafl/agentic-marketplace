import { afterEach, describe, it } from "vitest";
import { CopilotCliAdapter } from "./index.ts";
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

describe("github.copilot.cli adapter", () => {
  it("emits reproducible, verified dist packages for dockhand-gitops and prompt-engineering", async () => {
    const adapter = new CopilotCliAdapter("working-tree", validators);
    const outRoot1 = temp.makeTempDir("phase5-dist1-");
    const outRoot2 = temp.makeTempDir("phase5-dist2-");

    for (const pluginName of ["dockhand-gitops", "prompt-engineering"]) {
      await assertDeterministicEmission(adapter, pluginName, outRoot1, outRoot2);
    }
  });
});
