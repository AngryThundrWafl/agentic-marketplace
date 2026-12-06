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

  it("supports parenthesized titles, backslash escapes, and multiline whitespace", () => {
    const md = [
      "Read [ParensTitle](docs/spec.md (Spec Title)).",
      String.raw`Read [EscapedDest](docs/a\)b.md "Title \"Quoted\"").`,
      String.raw`Read [EscapedAngle](<docs/a\>b.md>).`,
      String.raw`Read \[NotALink\](docs/escaped.md).`,
      "Read [Multiline](\n  docs/multi.md\n  'Title'\n).",
      "Read [MultilineAngle](\n\t<docs/multi angle.md>\n).",
    ].join("\n");

    expect(extractMarkdownLinkDestinations(md)).toEqual([
      "docs/spec.md",
      "docs/a)b.md",
      "docs/a>b.md",
      "docs/multi.md",
      "docs/multi angle.md",
    ]);
  });

  it("handles unclosed inline code spans, longer closing fences, and backticks in info strings", () => {
    expect(
      extractMarkdownLinkDestinations("Unclosed `inline [RealAfterUnclosed](docs/unclosed-tick.md)"),
    ).toEqual(["docs/unclosed-tick.md"]);

    const md = [
      "``code ` inner`` [AfterDoubleTick](docs/after-double.md)",
      "",
      "````md",
      "[IgnoredIn4Ticks](missing/4ticks.md)",
      "```",
      "[StillIgnored](missing/3ticks.md)",
      "`````",
      "",
      "~~~md",
      "[IgnoredIn3Tildes](missing/3tildes.md)",
      "~~~~",
      "",
      "```info`with`backticks",
      "[ExtractedFromInvalidFence](docs/invalid-info.md)",
      "```",
    ].join("\n");

    expect(extractMarkdownLinkDestinations(md)).toEqual([
      "docs/after-double.md",
      "docs/invalid-info.md",
    ]);
  });

  it("ignores empty, unclosed, or unbalanced link destinations", () => {
    const md = [
      'Empty [A]() and [B](<>) and [C](   ) and [C2]( <> "title" ).',
      "Unclosed [D](docs/unclosed.md",
      "Unbalanced [E](docs/a(b).md",
      "UnclosedAngle [F](<docs/unclosed.md)",
      "MultilineAngle [G](<docs/line1\nline2>)",
      'UnclosedTitle [H](docs/h.md "missing quote',
    ].join("\n");

    expect(extractMarkdownLinkDestinations(md)).toEqual([]);
  });
});
