import path from "node:path";
import { fileURLToPath } from "node:url";

const PKG_DIR = path.dirname(fileURLToPath(import.meta.url));
const SKILLS_DIR = path.join(PKG_DIR, ".opencode/skills");

/**
 * OpenCode v2 plugin entrypoint registering bundled skills.
 */
export default {
  id: "@angrythundrwafl/prompt-engineering-opencode",
  async setup(context) {
    if (true && context?.skill?.transform) {
      await context.skill.transform((draft) => {
        draft.source({ type: "directory", path: SKILLS_DIR });
      });
    }
  },
};
