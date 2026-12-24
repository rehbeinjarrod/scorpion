import { type Offsets, parseMarkdown } from "./parse.ts";

export function sectionsOf(text: string): Offsets[] {
  const headings = parseMarkdown(text)
    .children.filter((node) => node.type === "heading")
    .map((node) => node.position?.start.offset ?? 0);
  const starts = [0, ...headings];
  return starts.map((start, index) => ({
    start,
    end: starts[index + 1] ?? text.length,
  }));
}
