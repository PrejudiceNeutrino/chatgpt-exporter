import type { Cell } from "../model";

type EffectiveCell = {
  cell: Cell;
  span: number;
  merge?: "restart" | "continue";
};

// Resolve HTML rowspan into Word's explicit vertically merged continuation
// cells. Even rows with both horizontal and vertical merges cover the grid.
function grid(rows: Cell[][]) {
  const nextRow = new Map<number, { cell: Cell; left: number; span: number }>();
  let columns = 0;
  const normalized = rows.map((row, ri) => {
    const pending = new Map(nextRow);
    nextRow.clear();
    const cells: EffectiveCell[] = [];
    let col = 0;
    const continueMerged = () => {
      while (pending.has(col)) {
        const entry = pending.get(col)!;
        cells.push({ cell: entry.cell, span: entry.span, merge: "continue" });
        pending.delete(col);
        if (--entry.left) nextRow.set(col, entry);
        col += entry.span;
      }
    };
    for (const cell of row) {
      continueMerged();
      const span = Math.max(1, Math.min(63, Math.trunc(cell.colSpan || 1)));
      const down = Math.max(
        1,
        Math.min(rows.length - ri, Math.trunc(cell.rowSpan || 1)),
      );
      cells.push({ cell, span, merge: down > 1 ? "restart" : undefined });
      if (down > 1) nextRow.set(col, { cell, left: down - 1, span });
      col += span;
    }
    while (pending.size) {
      if (pending.has(col)) continueMerged();
      else if ([...pending.keys()].some((start) => start < col))
        throw Error(
          "A table contains overlapping cells. Please simplify its spans for Word.",
        );
      else {
        cells.push({ cell: { blocks: [], header: false }, span: 1 });
        col++;
      }
    }
    columns = Math.max(columns, col);
    return { cells, col };
  });
  if (columns > 63)
    throw Error(
      "Word supports up to 63 columns. Split the table and try again.",
    );
  for (const row of normalized)
    if (row.col < columns)
      row.cells.push({
        cell: { blocks: [], header: false },
        span: columns - row.col,
      });
  return { columns, normalized };
}
export async function table(
  rows: Cell[][],
  width: number,
  contents: (cell: Cell, available: number) => Promise<string>,
) {
  const { columns, normalized } = grid(rows);
  if (!columns) return "<w:p/>";
  const size = Math.floor((width * 15) / columns);
  const borders = ["top", "left", "bottom", "right", "insideH", "insideV"]
    .map((edge) => `<w:${edge} w:val="single" w:sz="4" w:color="B7C8CF"/>`)
    .join("");
  const padding = ["top", "left", "bottom", "right"]
    .map(
      (side) =>
        `<w:${side} w:w="${side === "top" || side === "bottom" ? 60 : 110}" w:type="dxa"/>`,
    )
    .join("");
  let out = `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${borders}</w:tblBorders><w:tblCellMar>${padding}</w:tblCellMar></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${size}"/>`.repeat(columns)}</w:tblGrid>`;
  let heading = true;
  for (const row of normalized) {
    heading &&= row.cells.every((c) => c.cell.header);
    out +=
      "<w:tr><w:trPr><w:cantSplit/>" +
      (heading ? "<w:tblHeader/>" : "") +
      "</w:trPr>";
    for (const { cell, span, merge } of row.cells) {
      const body =
        merge === "continue"
          ? ""
          : await contents(cell, Math.max(1, (width * span) / columns - 12));
      out += `<w:tc><w:tcPr><w:tcW w:w="${size * span}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}${merge ? `<w:vMerge w:val="${merge}"/>` : ""}${cell.header ? '<w:shd w:val="clear" w:fill="E8F0F3"/>' : ""}</w:tcPr>${body}${body.endsWith("</w:p>") ? "" : "<w:p/>"}</w:tc>`;
    }
    out += "</w:tr>";
  }
  return out + "</w:tbl>";
}
