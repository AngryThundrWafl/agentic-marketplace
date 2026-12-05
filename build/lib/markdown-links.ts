/**
 * Extracts inline Markdown link destinations `[label](dest)` while ignoring
 * fenced code blocks, inline code spans, angle-bracket delimiters, and titles.
 */
export function extractMarkdownLinkDestinations(markdown: string): string[] {
  const destinations: string[] = [];
  const lines = markdown.split(/\r?\n/);
  const filteredLines: string[] = [];

  let activeFenceChar: string | null = null;
  let activeFenceLen = 0;

  for (const line of lines) {
    if (activeFenceChar === null) {
      const openMatch = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
      if (openMatch) {
        const fence = openMatch[1] ?? "";
        const rest = openMatch[2] ?? "";
        // Backtick info strings cannot contain backticks in CommonMark.
        if (!(fence.startsWith("`") && rest.includes("`"))) {
          activeFenceChar = fence[0] ?? "`";
          activeFenceLen = fence.length;
          continue;
        }
      }
      filteredLines.push(line);
    } else {
      const closeMatch = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
      const closeFence = closeMatch?.[1];
      if (closeFence && closeFence[0] === activeFenceChar && closeFence.length >= activeFenceLen) {
        activeFenceChar = null;
        activeFenceLen = 0;
      }
    }
  }

  const text = filteredLines.join("\n");
  let i = 0;

  while (i < text.length) {
    // Skip inline code spans (matching run of N backticks)
    if (text[i] === "`") {
      let ticks = 0;
      while (i + ticks < text.length && text[i + ticks] === "`") {
        ticks += 1;
      }
      let j = i + ticks;
      let closed = false;
      while (j < text.length) {
        if (text[j] === "`") {
          let closeTicks = 0;
          while (j + closeTicks < text.length && text[j + closeTicks] === "`") {
            closeTicks += 1;
          }
          if (closeTicks === ticks) {
            i = j + closeTicks;
            closed = true;
            break;
          }
          j += closeTicks;
        } else {
          j += 1;
        }
      }
      if (!closed) {
        i += ticks;
      }
      continue;
    }

    if (text[i] === "\\" && i + 1 < text.length) {
      i += 2;
      continue;
    }

    if (text[i] === "]" && text[i + 1] === "(") {
      let cursor = i + 2;
      while (cursor < text.length && (text[cursor] === " " || text[cursor] === "\t" || text[cursor] === "\n")) {
        cursor += 1;
      }

      let rawDest = "";
      let parsed = false;

      if (text[cursor] === "<") {
        cursor += 1;
        while (cursor < text.length && text[cursor] !== ">" && text[cursor] !== "\n") {
          if (text[cursor] === "\\" && cursor + 1 < text.length) {
            rawDest += text[cursor + 1];
            cursor += 2;
          } else {
            rawDest += text[cursor];
            cursor += 1;
          }
        }
        if (text[cursor] === ">") {
          cursor += 1;
          parsed = true;
        }
      } else {
        let parenDepth = 0;
        while (cursor < text.length) {
          const ch = text[cursor]!;
          if (ch === "\\" && cursor + 1 < text.length) {
            rawDest += text[cursor + 1];
            cursor += 2;
          } else if (ch === "(") {
            parenDepth += 1;
            rawDest += ch;
            cursor += 1;
          } else if (ch === ")") {
            if (parenDepth === 0) {
              parsed = true;
              break;
            }
            parenDepth -= 1;
            rawDest += ch;
            cursor += 1;
          } else if (ch === " " || ch === "\t" || ch === "\n") {
            parsed = true;
            break;
          } else {
            rawDest += ch;
            cursor += 1;
          }
        }
      }

      if (parsed) {
        // Consume optional whitespace and optional title ("...", '...', (...)) up to ')'
        while (cursor < text.length && (text[cursor] === " " || text[cursor] === "\t" || text[cursor] === "\n")) {
          cursor += 1;
        }
        const quote = text[cursor];
        if (quote === '"' || quote === "'" || quote === "(") {
          const closeQuote = quote === "(" ? ")" : quote;
          cursor += 1;
          while (cursor < text.length && text[cursor] !== closeQuote) {
            cursor += text[cursor] === "\\" && cursor + 1 < text.length ? 2 : 1;
          }
          if (text[cursor] === closeQuote) {
            cursor += 1;
          }
          while (cursor < text.length && (text[cursor] === " " || text[cursor] === "\t" || text[cursor] === "\n")) {
            cursor += 1;
          }
        }

        if (text[cursor] === ")") {
          if (rawDest.length > 0) {
            destinations.push(rawDest);
          }
          i = cursor + 1;
          continue;
        }
      }
    }

    i += 1;
  }

  return destinations;
}
