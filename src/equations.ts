import type { MathNode, Block, ExportDocument, Inline } from "./model";
export function sourceOf(math: MathNode) {
  if (!math.tex) return math.mathml ?? "";
  return math.display ? "\\[" + math.tex + "\\]" : "\\(" + math.tex + "\\)";
}
export function equationSources(doc: ExportDocument) {
  const result: string[] = [];
  function visit(node: Block | Inline) {
    switch (node.type) {
      case "math":
        result.push(sourceOf(node));
        break;
      case "quote":
        node.blocks.forEach(visit);
        break;
      case "list":
        node.items.forEach((group) => group.forEach(visit));
        break;
      case "table":
        node.rows.forEach((row) =>
          row.forEach((cell) => cell.blocks.forEach(visit)),
        );
        break;
      case "paragraph":
      case "heading":
      case "caption":
        node.children.forEach(visit);
        break;
    }
  }
  doc.turns.forEach((t) => t.blocks.forEach(visit));
  return result;
}
export const section = "Equation sources";
export const entry = (i: number, source: string) =>
  "[" + (i + 1) + "] " + source;
export function appendix(sources: string[]): Block[] {
  return [
    { type: "heading", level: 2, children: [{ type: "text", text: section }] },
    {
      type: "caption",
      children: [
        {
          type: "text",
          text: "Check the converted notation against these originals in document order.",
        },
      ],
    },
    ...sources.map((source, i): Block => ({
      type: "code",
      text: entry(i, source),
    })),
  ];
}
