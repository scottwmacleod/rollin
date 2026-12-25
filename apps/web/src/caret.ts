export function caretLines(source: string, span: { start: number; end: number }): [string, string] {
  const bytes = new TextEncoder().encode(source);
  const decoder = new TextDecoder();
  const start = Array.from(decoder.decode(bytes.slice(0, span.start))).length;
  const len = Math.max(1, Array.from(decoder.decode(bytes.slice(span.start, span.end))).length);
  const line = Array.from(source, (c) => (c < " " || c === "\u007f" ? " " : c)).join("");
  return [line, " ".repeat(start) + "^".repeat(len)];
}
