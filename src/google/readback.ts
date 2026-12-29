import { normalizeText, type Description, type TextMatch } from "./source";
import type { Block, ExportDocument, Styles, Typography } from "../model";

type Dimension = { magnitude?: number; unit?: string };
type TextStyle = {
  weightedFontFamily?: { fontFamily?: string };
  fontSize?: Dimension;
  foregroundColor?: {
    color?: { rgbColor?: { red?: number; green?: number; blue?: number } };
  };
  bold?: boolean;
  italic?: boolean;
  strikethrough?: boolean;
  underline?: boolean;
  link?: { url?: string };
  baselineOffset?: string;
};
type ParagraphStyle = {
  namedStyleType?: string;
  alignment?: string;
  lineSpacing?: number;
  spaceAbove?: Dimension;
  spaceBelow?: Dimension;
};
type Paragraph = {
  paragraphStyle?: ParagraphStyle;
  bullet?: object;
  elements?: {
    textRun?: { content?: string; textStyle?: TextStyle };
    equation?: object;
    inlineObjectElement?: object;
  }[];
};
type Element = {
  paragraph?: Paragraph;
  table?: {
    tableRows?: { tableCells?: { content?: Element[] }[] }[];
    columns?: number;
  };
};
export type Snapshot = {
  documentStyle?: { documentFormat?: { documentMode?: string } };
  body?: { content?: Element[] };
};

interface SavedRun {
  start: number;
  end: number;
  style?: TextStyle;
  paragraph: Paragraph;
}

// A Google text run may be split at a link, a style change or an arbitrary
// boundary. Index the same normalized text stream used for body verification.
export function scan(elements: Element[]) {
  const runs: SavedRun[] = [];
  const tables: { rows: number; columns?: number }[] = [];
  const objects: { kind: "equation" | "inline"; paragraph: Paragraph }[] = [];
  let text = "",
    bullets = 0,
    equations = 0,
    offset = 0,
    separator = false;
  function visit(blocks: Element[]) {
    for (const block of blocks) {
      const p = block.paragraph;
      if (p?.bullet) bullets++;
      for (const item of p?.elements ?? []) {
        if (!p) continue;
        if (item.equation) {
          equations++;
          objects.push({ kind: "equation", paragraph: p });
        }
        if (item.inlineObjectElement)
          objects.push({ kind: "inline", paragraph: p });
        const value = item.textRun?.content;
        if (!value) continue;
        text += value;
        const normalized = normalizeText(value);
        const length = normalized.trim().length;
        if (length) {
          if (offset && (separator || normalized.startsWith(" "))) offset++;
          runs.push({
            start: offset,
            end: offset + length,
            style: item.textRun?.textStyle,
            paragraph: p,
          });
          offset += length;
        }
        separator = normalized.endsWith(" ");
      }
      if (block.table) {
        const rows = block.table.tableRows ?? [];
        tables.push({ rows: rows.length, columns: block.table.columns });
        for (const row of rows)
          for (const cell of row.tableCells ?? []) visit(cell.content ?? []);
      }
    }
  }
  visit(elements);
  return {
    text,
    equations,
    images: objects.length - equations,
    objects,
    runs,
    tables,
    bullets,
  };
}
type Saved = ReturnType<typeof scan>;

function expectedStructure(doc: ExportDocument) {
  let bullets = 0;
  const tables: { rows: number; columns: number }[] = [];
  function visit(items: Block[]) {
    for (const node of items) {
      switch (node.type) {
        case "quote":
          visit(node.blocks);
          break;
        case "table":
          tables.push({
            rows: node.rows.length,
            columns:
              node.rows[0]?.reduce((sum, c) => sum + (c.colSpan ?? 1), 0) ?? 0,
          });
          for (const row of node.rows)
            for (const cell of row) visit(cell.blocks);
          break;
        case "list":
          bullets += node.items.length;
          node.items.forEach(visit);
      }
    }
  }
  for (const turn of doc.turns) visit(turn.blocks);
  return { tables, bullets };
}

const alignments = {
  left: "START",
  center: "CENTER",
  right: "END",
  justify: "JUSTIFIED",
};
const different = (
  actual: number | undefined,
  expected: number,
  tolerance: number,
) => actual !== undefined && Math.abs(actual - expected) > tolerance;

// These checks can identify discrepancies. An absent/inherited property never
// establishes that a specific font, position or spacing actually rendered.
function paragraphChecks(
  changes: Set<string>,
  style: ParagraphStyle | undefined,
  expected: Typography,
) {
  if (!style) return;
  if (style.alignment && style.alignment !== alignments[expected.align])
    changes.add("alignment");
  if (
    different(style.lineSpacing, expected.line * 100, 1) ||
    different(style.spaceAbove?.magnitude, expected.before, 0.5) ||
    different(style.spaceBelow?.magnitude, expected.after, 0.5)
  )
    changes.add("paragraph spacing");
}

function textChecks(
  changes: Set<string>,
  style: TextStyle | undefined,
  run: TextMatch["run"],
  expected: Typography,
) {
  const family = style?.weightedFontFamily?.fontFamily;
  if (
    typeof family === "string" &&
    family.toLowerCase() !== expected.font.toLowerCase()
  )
    changes.add("font family");
  if (different(style?.fontSize?.magnitude, expected.size, 0.5))
    changes.add("font size");
  const color = style?.foregroundColor?.color?.rgbColor;
  if (
    color &&
    [color.red, color.green, color.blue].some(
      (value, i) =>
        Math.abs(
          (value ?? 0) * 255 -
            parseInt(expected.color.slice(1 + 2 * i, 3 + 2 * i), 16),
        ) > 1,
    )
  )
    changes.add("text color");
  // The Word adapter uses bold for semibold or heavier text.
  const flags = {
    bold: !!run.bold || expected.weight >= 600,
    italic: !!run.italic,
    strikethrough: !!run.strike,
    underline: !!run.underline || !!run.href,
  };
  for (const flag of Object.keys(flags) as (keyof typeof flags)[])
    if (style?.[flag] !== undefined && style[flag] !== flags[flag])
      changes.add(flag);
  const script =
    style?.baselineOffset === "SUBSCRIPT"
      ? "sub"
      : style?.baselineOffset === "SUPERSCRIPT"
        ? "sup"
        : undefined;
  if (script !== run.script) changes.add("subscripts or superscripts");
}

export function checkFormatting(
  saved: Saved,
  matches: TextMatch[],
  styles: Styles,
) {
  const changes = new Set<string>();
  const warnings: string[] = [];
  let changedLink = false,
    changedCitation = false,
    heading = false,
    cursor = 0;
  for (const { kind, run, start, end } of matches) {
    while (cursor < saved.runs.length && saved.runs[cursor].end <= start)
      cursor++;
    for (
      let i = cursor;
      i < saved.runs.length && saved.runs[i].start < end;
      i++
    ) {
      const { style, paragraph } = saved.runs[i];
      const p = paragraph.paragraphStyle;
      const expected =
        styles[run.citation ? "citation" : run.code ? "code" : kind];
      if (run.href && style?.link?.url !== run.href) {
        if (run.citation) changedCitation = true;
        else changedLink = true;
      }
      if (/^h[1-6]$/.test(kind) && p?.namedStyleType !== "HEADING_" + kind[1])
        heading = true;
      textChecks(changes, style, run, expected);
      paragraphChecks(changes, p, styles[kind]);
    }
  }
  if (changedLink)
    warnings.push(
      "One or more hyperlink destinations could not be confirmed. Check the links in the saved Doc.",
    );
  if (changedCitation)
    warnings.push(
      "One or more citation links could not be confirmed. Check the references in the saved Doc.",
    );
  if (heading)
    warnings.push(
      "Some headings could not be confirmed as Google Docs heading styles. Check the document outline.",
    );
  if (changes.size)
    warnings.push(
      "Google reported differences in " +
        [...changes].join(", ") +
        ". Compare the Doc with your preset.",
    );
  return warnings;
}

export interface Fallbacks {
  sourceEquations: number[];
  imageEquations: number[];
}
export function checkImport(
  doc: ExportDocument,
  saved: Saved,
  description: Description,
  styles: Styles,
  fallback: Fallbacks,
) {
  const warnings: string[] = [];
  const expected = expectedStructure(doc);
  if (
    expected.tables.length !== saved.tables.length ||
    expected.tables.some(({ rows, columns }, i) => {
      const returned = saved.tables[i];
      return (
        rows !== returned.rows ||
        (returned.columns !== undefined && columns !== returned.columns)
      );
    })
  )
    warnings.push(
      "Google returned a different table count or dimensions. Check the table rows, columns and merged cells.",
    );
  if (expected.bullets !== saved.bullets)
    warnings.push(
      "Google returned a different number of list items. Check numbering and nesting.",
    );
  const sourceNumbers = new Set(fallback.sourceEquations),
    imageNumbers = new Set(fallback.imageEquations);
  const expectedObjects: { kind: "equation" | "inline"; display: boolean }[] =
    [];
  let index = 0;
  for (const { children } of description.lines)
    for (const node of children) {
      if (node.type === "media")
        expectedObjects.push({ kind: "inline", display: false });
      if (node.type !== "math") continue;
      index++;
      if (!sourceNumbers.has(index))
        expectedObjects.push({
          kind: imageNumbers.has(index) ? "inline" : "equation",
          display: node.display,
        });
    }
  const nativeCount = index - sourceNumbers.size - imageNumbers.size;
  if (nativeCount !== saved.equations)
    warnings.push(
      "The upload contained " +
        nativeCount +
        " editable Word equation(s). Google reported a different count. Check for missing or flattened equations.",
    );
  if (saved.images < description.media + imageNumbers.size)
    warnings.push(
      "Google reported " +
        saved.images +
        " inline object(s) for " +
        description.media +
        " original visual(s) and " +
        imageNumbers.size +
        " equation image(s). Check for missing visuals.",
    );
  if (saved.images > description.media + imageNumbers.size)
    warnings.push(
      "Google returned additional inline objects. Check whether any equations became images.",
    );
  if (saved.objects.length === expectedObjects.length) {
    if (expectedObjects.some(({ kind }, i) => saved.objects[i].kind !== kind))
      warnings.push(
        "The order or type of equations and visuals changed during import. Compare against the source appendix.",
      );
    else if (
      expectedObjects.some(({ display }, i) => {
        const align = saved.objects[i].paragraph.paragraphStyle?.alignment;
        return (
          display && align && align !== alignments[styles.displayMath.align]
        );
      })
    )
      warnings.push(
        "Google reported different display equation alignment. Check displayed formulas in the saved Doc.",
      );
  }
  return warnings;
}
