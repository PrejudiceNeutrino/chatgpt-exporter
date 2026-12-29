import type {
  Block,
  Category,
  ExportDocument,
  Inline,
  MathNode,
  Styles,
  Typography,
} from "../model";

type TextRun = Extract<Inline, { type: "text" }>;
type Part = Inline & { marker?: boolean };
type Paragraph = { kind: Category; indent: number; children: Part[] };

function literal(text: string): TextRun {
  return { type: "text", text };
}

// Source-only list markers and cell separators do not occur in converted DOCX text.
function marker(text: string): Part {
  return { ...literal(text), marker: true };
}

function paragraphs(
  blocks: Block[],
  kind: Category = "body",
  indent = 0,
): Paragraph[] {
  const result: Paragraph[] = [];
  for (const b of blocks) {
    switch (b.type) {
      case "quote":
        result.push(...paragraphs(b.blocks, "quote", indent + 1));
        break;
      case "list":
        b.items.forEach((item, i) => {
          const lines = paragraphs(item, kind, indent + 1);
          const prefix = marker(
            b.ordered ? String((b.start ?? 1) + i) + ". " : "• ",
          );
          if (!lines.length || lines[0].indent !== indent + 1)
            lines.unshift({ kind, indent: indent + 1, children: [] });
          lines[0].children = [prefix, ...lines[0].children];
          result.push(...lines);
        });
        break;
      case "table":
        for (const row of b.rows) {
          const children: Part[] = [];
          row.forEach((cell, column) => {
            if (column) children.push(marker("  |  "));
            paragraphs(cell.blocks, "table").forEach((p, i) => {
              if (i) children.push(marker(" · "));
              for (const node of p.children)
                children.push(
                  node.type === "text" && cell.header
                    ? { ...node, bold: true }
                    : node,
                );
            });
          });
          result.push({ kind: "table", indent, children });
        }
        break;
      case "rule":
        result.push({ kind, indent, children: [marker("────────")] });
        break;
      case "code":
        result.push({ kind: "code", indent, children: [literal(b.text)] });
        break;
      case "math":
        result.push({
          kind: b.display ? "displayMath" : "inlineMath",
          indent,
          children: [b],
        });
        break;
      case "media":
        result.push({ kind: "caption", indent, children: [b] });
        break;
      case "heading":
        result.push({
          kind: ("h" + b.level) as Category,
          indent,
          children: b.children,
        });
        break;
      case "caption":
        result.push({ kind: "caption", indent, children: b.children });
        break;
      case "paragraph":
        result.push({
          kind:
            b.children.length === 1 &&
            b.children[0].type === "math" &&
            b.children[0].display
              ? "displayMath"
              : kind,
          indent,
          children: b.children,
        });
    }
  }
  return result;
}

function mathSource(math: MathNode) {
  const value = math.tex
    ? math.display
      ? "\\[" + math.tex + "\\]"
      : "\\(" + math.tex + "\\)"
    : math.mathml;
  if (!value || clean(value) !== value.replace(/\r\n?/g, "\n"))
    throw new Error(
      "An equation has missing or unsupported source. Inspect the selection before exporting.",
    );
  return clean(value);
}

export function describe(doc: ExportDocument) {
  const lines: Paragraph[] = [
    { kind: "title", indent: 0, children: [literal(doc.title)] },
  ];
  for (const turn of doc.turns)
    lines.push(
      ...paragraphs(turn.blocks, turn.role === "user" ? "prompt" : "body"),
    );
  const sources: string[] = [];
  let media = 0;
  for (const p of lines)
    for (const n of p.children) {
      if (n.type === "math") sources.push(mathSource(n));
      if (n.type === "media") media++;
    }
  return { lines, sources, media };
}
export type Description = ReturnType<typeof describe>;

const section = "Equation sources";
export function appendix(sources: string[]): Block[] {
  return [
    { type: "heading", level: 2, children: [literal(section)] },
    {
      type: "caption",
      children: [
        literal(
          "Check the converted notation against these originals in document order.",
        ),
      ],
    },
    ...sources.map((source, i): Block => ({
      type: "code",
      text: entry(i, source),
    })),
  ];
}

function entry(index: number, source: string) {
  return "[" + (index + 1) + "] " + source;
}

export function checkConversion(
  description: Description,
  savedText: string,
  url: string,
) {
  // DOCX soft breaks can become vertical tabs in Docs.
  const text = "\n" + savedText.replace(/\v|\r\n?/g, "\n") + "\n";
  let body = text;
  if (description.sources.length) {
    const heading = "\n" + section + "\n";
    const at = text.lastIndexOf(heading);
    let cursor = at < 0 ? text.length : at + heading.length - 1;
    let missing = 0;
    for (const [i, source] of description.sources.entries()) {
      const line = "\n" + entry(i, source) + "\n";
      const position = text.indexOf(line, cursor);
      if (position < 0) missing++;
      else cursor = position + line.length - 1;
    }
    if (missing)
      throw new Error(
        "Could not confirm " +
          missing +
          " equation source(s) after conversion. Check " +
          url +
          " and export in source mode.",
      );
    body = text.slice(0, at);
  }
  // Compare visible text nodes in order, excluding the appendix, automatic
  // numbering and the textual separators used only in source mode.
  const normalize = (s: string) => s.normalize().replace(/\s+/g, " ").trim();
  const visible = normalize(body);
  let cursor = 0;
  for (const { children } of description.lines)
    for (const run of children) {
      if (run.type !== "text" || run.marker) continue;
      const expected = normalize(run.text);
      if (!expected) continue;
      const at = visible.indexOf(expected, cursor);
      if (at < 0)
        throw new Error(
          "Some document text was lost or changed during conversion. Check " +
            url +
            " and try source mode.",
        );
      cursor = at + expected.length;
    }
}

const pt = (magnitude: number) => ({ magnitude, unit: "PT" });
const alignments = {
  left: "START",
  center: "CENTER",
  right: "END",
  justify: "JUSTIFIED",
};

function paragraphStyle({ kind, indent }: Paragraph, s: Typography) {
  return {
    namedStyleType:
      kind === "title"
        ? "TITLE"
        : /^h[1-6]$/.test(kind)
          ? "HEADING_" + kind[1]
          : "NORMAL_TEXT",
    alignment: alignments[s.align],
    lineSpacing: s.line * 100,
    spaceAbove: pt(s.before),
    spaceBelow: pt(s.after),
    indentStart: pt(Math.min(indent, 8) * 16),
  };
}

function textStyle(s: Typography, n?: TextRun) {
  const [red, green, blue] = [1, 3, 5].map(
    (i) => parseInt(s.color.slice(i, i + 2), 16) / 255,
  );
  const link =
    n?.href && /^(?:https?:\/\/|mailto:)/i.test(n.href)
      ? { url: n.href }
      : undefined;
  const weight = Math.max(100, Math.min(900, Math.round(s.weight / 100) * 100));
  return {
    weightedFontFamily: {
      fontFamily: s.font,
      weight: n?.bold ? Math.max(weight, 700) : weight,
    },
    fontSize: pt(s.size),
    foregroundColor: { color: { rgbColor: { red, green, blue } } },
    bold: !!n?.bold || weight >= 700,
    italic: !!n?.italic,
    underline: !!n?.underline || !!link,
    strikethrough: !!n?.strike,
    ...(link ? { link } : {}),
    ...(n?.script
      ? { baselineOffset: n.script === "sub" ? "SUBSCRIPT" : "SUPERSCRIPT" }
      : {}),
  };
}

// Docs strips controls and BMP private-use characters. Compute offsets on the actual UTF-16 payload.
function clean(text: string) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\p{Cc}\ue000-\uf8ff]/gu, (c) => {
      const code = c.charCodeAt(0);
      return code < 9 || (code >= 12 && code <= 31) || code >= 0xe000 ? "�" : c;
    });
}

export function sourcePlan(description: Description, styles: Styles) {
  const warnings = new Set<string>();
  if (description.media)
    warnings.add(
      "Source mode uses media descriptions only. Use DOCX conversion to include embedded images and diagrams.",
    );
  if (description.sources.length)
    warnings.add("Equations are editable TeX or MathML text in source mode.");
  const requests: object[] = [];
  let text = "";
  for (const line of description.lines) {
    if (line.kind === "table")
      warnings.add(
        "Source mode represents tables as separated text rows. Use DOCX conversion for table structure.",
      );
    if (text) text += "\n";
    const startIndex = text.length + 1;
    const runs: object[] = [];
    for (const node of line.children) {
      const begin = text.length + 1;
      let style = styles[line.kind];
      switch (node.type) {
        case "break":
          text += "\n";
          continue;
        case "media":
          text += "[" + clean(node.alt || "Image") + "]";
          style = styles.caption;
          break;
        case "math":
          text += mathSource(node);
          style = styles[node.display ? "displayMath" : "inlineMath"];
          break;
        case "text": {
          const value = clean(node.text);
          if (value !== node.text.replace(/\r\n?/g, "\n"))
            warnings.add(
              "Unsupported control or private-use characters were replaced with �.",
            );
          text += value;
          if (node.citation) style = styles.citation;
          else if (node.code) style = styles.code;
          break;
        }
      }
      const endIndex = text.length + 1;
      if (begin === endIndex) continue;
      const styleData = textStyle(
        style,
        node.type === "text" ? node : undefined,
      );
      runs.push({
        updateTextStyle: {
          range: { startIndex: begin, endIndex },
          textStyle: styleData,
          fields: Object.keys(styleData).join(","),
        },
      });
    }
    const endIndex = text.length + 1;
    if (startIndex === endIndex) continue;
    const paragraph = paragraphStyle(line, styles[line.kind]);
    requests.push(
      {
        updateParagraphStyle: {
          range: { startIndex, endIndex },
          paragraphStyle: paragraph,
          fields: Object.keys(paragraph).join(","),
        },
      },
      ...runs,
    );
  }
  requests.unshift({ insertText: { location: { index: 1 }, text } });
  return { requests, text, warnings: [...warnings] };
}
