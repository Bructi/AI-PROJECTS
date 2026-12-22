/**
 * Normalize LaTeX and Markdown quirks so remark-math + rehype-katex + remark-gfm
 * render every equation, table, and code block cleanly.
 */
const BACKSPACE_LATEX_RE = new RegExp(
  `${String.fromCharCode(8)}(?=(?:eta|inom|ar|old|f|egin|oxed|ig))`,
  "g"
);

export function normalizeMathText(input) {
  if (!input) return "";
  let text = String(input);

  // 1. Restore JSON-unescaped control characters inside LaTeX commands
  text = text
    .replace(/\r(?=[a-zA-Z])/g, "\\r")
    .replace(/\f(?=[a-zA-Z])/g, "\\f")
    .replace(/\t(?=(?:imes|ext|heta|au|an|o|riangle|ilde|op|frac))/g, "\\t")
    .replace(BACKSPACE_LATEX_RE, "\\b");

  // 2. Normalize \( ... \) and \[ ... \] to $ ... $ and $$ ... $$
  text = text
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => `\n$$\n${inner.trim()}\n$$\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, inner) => `$${inner.trim()}$`);

  // 3. Ensure block math $$...$$ is surrounded by blank lines for remark-math
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_, inner) => {
    const fixedInner = inner.replace(
      /\n(?=(?:eq|abla|u|ot|atural|i|parallel|mid|leq|geq|subset|exists|ewline))/g,
      "\\n"
    );
    return `\n\n$$\n${fixedInner.trim()}\n$$\n\n`;
  });

  // 4. Trim accidental inner spaces in inline $ ... $ (remark-math requires no space next to $)
  //    and repair \n before LaTeX commands (\neq, \nabla, etc.) inside inline math
  text = text.replace(
    /(?<!\$)\$(?!\$)((?:[^\n$]|\n(?=(?:eq|abla|u|ot|atural|i|parallel|mid|leq|geq|subset|exists|ewline)))+?)(?<!\$)\$(?!\$)/g,
    (full, inner) => {
      const trimmed = inner.trim();
      if (!trimmed) return full;
      // If it looks like currency (e.g. "50" or "50 for"), leave as-is
      if (/^\d+(?:[.,]\d+)?(?:\s+[a-zA-Z]{2,})/.test(trimmed)) {
        return full;
      }
      const fixed = trimmed.replace(
        /\n(?=(?:eq|abla|u|ot|atural|i|parallel|mid|leq|geq|subset|exists|ewline))/g,
        "\\n"
      );
      return `$${fixed}$`;
    }
  );

  // 5. Ensure a blank line before GFM Markdown tables so remark-gfm always parses them
  text = text.replace(/([^\n])\n(\|[^\n]+\|\n\|[\s:|-]+\|)/g, "$1\n\n$2");

  return text;
}
