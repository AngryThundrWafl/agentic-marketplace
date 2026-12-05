import { describe, expect, it } from "vitest";
import { extractMarkdownLinkDestinations } from "./markdown-links.ts";

describe("extractMarkdownLinkDestinations", () => {
  it("extracts destinations with optional titles, angle brackets, and balanced parens", () => {
    const md = [
      'Read [Guide](references/guide.md "Guide Title").',
      "Read [Single](references/single.md 'Single Quote').",
      'Read [Angle](<references/angle.md> "With Delimiters").',
      "Read [Spaced](<references/my guide.md>).",
      "Read [Parens](docs/spec(v1).md).",
    ].join("\n");

    expect(extractMarkdownLinkDestinations(md)).toEqual([
      "references/guide.md",
      "references/single.md",
      "references/angle.md",
      "references/my guide.md",
      "docs/spec(v1).md",
    ]);
  });

  it("ignores links inside fenced code blocks and inline code spans", () => {
    const md = [
      "Inline example `[Ignored](missing/inline.md)` and ``[AlsoIgnored](missing/double.md)``.",
      "",
      "```markdown",
      "[Fenced](missing/fenced.md)",
      "```",
      "",
      "~~~md",
      "[TildeFenced](missing/tilde.md)",
      "~~~",
      "",
      "[Real](references/real.md)",
    ].join("\n");

    expect(extractMarkdownLinkDestinations(md)).toEqual(["references/real.md"]);
  });
});
