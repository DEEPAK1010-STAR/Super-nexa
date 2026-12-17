/**
 * Normalizes LaTeX delimiters and math expressions for remark-math + rehype-katex
 * without corrupting code blocks or inline code spans.
 */
export function formatMathMarkdown(text: string): string {
  if (!text) return '';

  // Split by closed fenced code blocks (```...```) and inline code (`...`),
  // plus any trailing unclosed fenced code block while streaming.
  const segments = text.split(/(```[\s\S]*?```|```[\s\S]*$|`[^`\n]+`)/g);

  return segments
    .map((segment, index) => {
      // Odd indices are code blocks / inline code — leave completely untouched
      if (index % 2 === 1) {
        return segment;
      }

      let out = segment;

      // Convert display math \[ ... \] -> $$\n...\n$$
      out = out.replace(/\\\[([\s\S]*?)\\\]/g, (_match, inner: string) => {
        const trimmed = inner.trim();
        return `\n$$\n${trimmed}\n$$\n`;
      });

      // Convert inline math \( ... \) -> $...$
      out = out.replace(/\\\(([\s\S]*?)\\\)/g, (_match, inner: string) => {
        const trimmed = inner.trim();
        return `$${trimmed}$`;
      });

      // Wrap standalone LaTeX math environments if they aren't already wrapped in $$...$$
      out = out.replace(
        /(^|[^$])(\\begin\{(equation\*?|align\*?|aligned|gather\*?|gathered|split|array|eqnarray\*?|cases|pmatrix|bmatrix|vmatrix|Bmatrix|Vmatrix|matrix|smallmatrix)\}[\s\S]*?\\end\{\3\})/g,
        (_match, prefix: string, envBlock: string) => {
          return `${prefix}\n$$\n${envBlock.trim()}\n$$\n`;
        }
      );

      return out;
    })
    .join('');
}
