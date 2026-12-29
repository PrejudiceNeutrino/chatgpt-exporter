import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { extractDocument } from "../src/extract";
import type { Format } from "../src/model";
import { defaultFormat, validateFormat } from "../src/presets";
import { renderDocx } from "../src/render";

// Exercise the full extraction -> DOCX package path. Read actual Word XML,
// including the style definitions referenced by paragraphs in the document.
const all = (parent: Element | Document, name: string) =>
  Array.from(parent.getElementsByTagName("w:" + name));
const first = (parent: Element | Document, name: string) =>
  all(parent, name)[0];
const attr = (node: Element, name = "val") => node.getAttribute("w:" + name);
const val = (parent: Element | Document, name: string) =>
  attr(first(parent, name));
const style = (styles: Document, id: string) =>
  all(styles, "style").find((s) => attr(s, "styleId") === id)!;
const measurements =
  "<table><tr><th>Time</th><th>Pressure</th></tr><tr><td>1 s</td><td>10 kPa</td></tr></table>";

async function exported(html: string, format = defaultFormat()) {
  const doc = extractDocument(
    new DOMParser().parseFromString(
      '<title>Measurements</title><main><div data-message-author-role="assistant">' +
        html +
        "</div></main>",
      "text/html",
    ),
  );
  const result = await renderDocx(doc, format);
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(result.value);
  });
  const files = unzipSync(new Uint8Array(buffer));
  function part(name: string) {
    const xml = new DOMParser().parseFromString(
      strFromU8(files["word/" + name + ".xml"]),
      "application/xml",
    );
    expect(xml.querySelector("parsererror")).toBeNull();
    return xml;
  }
  return {
    main: part("document"),
    styles: part("styles"),
    settings: part("settings"),
    warnings: result.warnings,
  };
}

describe("Word paper geometry in twips", () => {
  it.each([
    ["A4", false, 11906, 16838],
    ["A4", true, 16838, 11906],
    ["Letter", false, 12240, 15840],
    ["Letter", true, 15840, 12240],
    ["Legal", false, 12240, 20160],
    ["Legal", true, 20160, 12240],
  ] as const)(
    "%s landscape=%s preserves a half-inch margin and available table width",
    async (size, landscape, width, height) => {
      const format = defaultFormat();
      format.page = { size, landscape, margin: 12.7 };
      const { main } = await exported(measurements, format);
      const section = first(main, "sectPr");
      const page = first(section, "pgSz");
      expect(attr(page, "orient")).toBe(landscape ? "landscape" : "portrait");
      expect(Number(attr(page, "w"))).toBe(width);
      expect(Number(attr(page, "h"))).toBe(height);
      const margin = first(section, "pgMar");
      for (const edge of ["left", "right", "top", "bottom"])
        expect(attr(margin, edge)).toBe("720");
      const grid = all(first(main, "tblGrid"), "gridCol");
      expect(grid.map((c) => Number(attr(c, "w")))).toEqual([
        (width - 1440) / 2,
        (width - 1440) / 2,
      ]);
    },
  );
});

describe("table typography and grid semantics", () => {
  it("distinguishes header emphasis, shaded headings and body cells from default prose", async () => {
    const format = defaultFormat();
    Object.assign(format.styles.table, {
      font: "Georgia",
      size: 10.5,
      weight: 400,
      color: "#51347f",
    });
    const { main } = await exported("<p>Results</p>" + measurements, format);
    const [header, , data] = all(main, "tc");
    for (const cell of [header, data]) {
      expect(val(cell, "pStyle")).toBe("Exportertable");
      expect(attr(first(cell, "rFonts"), "ascii")).toBe("Georgia");
      expect(val(cell, "sz")).toBe("21");
      expect(val(cell, "color")).toBe("51347f");
    }
    expect(first(header, "b")).toBeDefined();
    expect(first(data, "b")).toBeUndefined();
    expect(attr(first(header, "shd"), "fill")).toBe("E8F0F3");
    expect(first(data, "shd")).toBeUndefined();
    const prose = all(main, "p").find((p) => p.textContent === "Results")!;
    expect(val(prose, "pStyle")).toBe("Normal");
    expect(attr(first(prose, "rFonts"), "ascii")).toBe(format.styles.body.font);
  });
  it("maps justified alignment, fractional line height and paragraph spacing to the linked style", async () => {
    const format = defaultFormat();
    Object.assign(format.styles.table, {
      align: "justify",
      before: 2.5,
      after: 6,
      line: 1.25,
      weight: 700,
    });
    const { main, styles } = await exported(measurements, format);
    const cell = all(main, "tc").at(-1)!;
    const linked = style(styles, val(cell, "pStyle")!);
    expect(val(linked, "jc")).toBe("both");
    const spacing = first(linked, "spacing");
    expect(
      ["before", "after", "line", "lineRule"].map((key) => attr(spacing, key)),
    ).toEqual(["50", "120", "300", "auto"]);
    expect(first(cell, "b")).toBeDefined();
  });
  it("retains nested inline code, citation, units, native math and subscripts in a table", async () => {
    const format = defaultFormat();
    format.styles.citation.color = "#334499";
    const { main, warnings } = await exported(
      '<table><tr><td><code>R</code> = \\(V/I\\) Ω, H<sub>2</sub> <a data-testid="citation" href="https://example.org/ref">[2]</a></td></tr></table>',
      format,
    );
    expect(warnings).toEqual([]);
    const cell = first(main, "tc");
    const code = all(cell, "r").find((run) => run.textContent === "R")!;
    expect(attr(first(code, "rFonts"), "ascii")).toBe(format.styles.code.font);
    expect(cell.getElementsByTagName("m:oMath")[0].textContent).toBe("V/I");
    expect(cell.textContent).toContain("Ω, H2");
    expect(val(cell, "vertAlign")).toBe("subscript");
    expect(val(first(cell, "hyperlink"), "color")).toBe("334499");
  });
  it("propagates a two-column merge across three rows without duplicating text", async () => {
    const { main } = await exported(
      '<table><tr><td rowspan="3" colspan="2">Batch B</td><td>α</td></tr><tr><td>β</td></tr><tr><td>γ</td></tr></table>',
    );
    const rows = all(main, "tr").map((row) => all(row, "tc"));
    expect(rows.map((c) => c.map((x) => x.textContent))).toEqual([
      ["Batch B", "α"],
      ["", "β"],
      ["", "γ"],
    ]);
    expect(rows.map((c) => val(c[0], "vMerge"))).toEqual([
      "restart",
      "continue",
      "continue",
    ]);
    for (const [merged, single] of rows) {
      expect(val(merged, "gridSpan")).toBe("2");
      expect(Number(attr(first(merged, "tcW"), "w"))).toBe(
        2 * Number(attr(first(single, "tcW"), "w")),
      );
      expect(merged.lastElementChild?.tagName).toBe("w:p");
    }
  });
  it("continues nonadjacent vertical merges around cells with live values", async () => {
    const { main } = await exported(
      '<table><tr><td rowspan="2">Left</td><td>A</td><td rowspan="2">Right</td></tr><tr><td>B</td></tr></table>',
    );
    const row = all(main, "tr")[1];
    const cells = all(row, "tc");
    expect(cells.map((c) => c.textContent)).toEqual(["", "B", ""]);
    expect([val(cells[0], "vMerge"), val(cells[2], "vMerge")]).toEqual([
      "continue",
      "continue",
    ]);
    expect(first(cells[1], "vMerge")).toBeUndefined();
  });
  it("constrains nested tables to the host cell and ends their host with a paragraph", async () => {
    const { main } = await exported(
      "<table><tr><td>Run 1</td><td>" + measurements + "</td></tr></table>",
    );
    const [outer, inner] = all(main, "tbl");
    const host = inner.parentElement!;
    expect(host.parentElement?.parentElement).toBe(outer);
    expect(host.lastElementChild?.tagName).toBe("w:p");
    const innerWidth = all(first(inner, "tblGrid"), "gridCol").reduce(
      (sum, n) => sum + Number(attr(n, "w")),
      0,
    );
    expect(innerWidth).toBeGreaterThan(0);
    expect(innerWidth).toBeLessThan(Number(attr(first(host, "tcW"), "w")));
    expect(all(inner, "tc").map((c) => c.textContent)).toEqual([
      "Time",
      "Pressure",
      "1 s",
      "10 kPa",
    ]);
  });
  it("pads incomplete rows with a blank spanning cell so later rows stay aligned", async () => {
    const { main } = await exported(
      "<table><tr><td>A</td></tr><tr><td>X</td><td>Y</td><td>Z</td></tr></table>",
    );
    const [firstRow, lastRow] = all(main, "tr");
    const blank = all(firstRow, "tc")[1];
    expect(blank.textContent).toBe("");
    expect(val(blank, "gridSpan")).toBe("2");
    expect(all(lastRow, "tc").map((c) => c.textContent)).toEqual([
      "X",
      "Y",
      "Z",
    ]);
  });
  it("rejects overlapping input spans instead of shifting a data column", async () => {
    await expect(
      exported(
        '<table><tr><td>X</td><td rowspan="2">Y</td></tr><tr><td colspan="2">Overlap</td></tr></table>',
      ),
    ).rejects.toThrow(/overlapping cells/i);
  });
  it("repeats only contiguous leading header rows and prevents splits in every row", async () => {
    const { main } = await exported(
      '<table><tr><th colspan="2">Pressure</th></tr><tr><th>Min</th><th>Max</th></tr><tr><td>2</td><td>6</td></tr><tr><th>Total</th><th>8</th></tr></table>',
    );
    const rows = all(main, "tr");
    expect(rows.map((r) => !!first(r, "tblHeader"))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    for (const row of rows)
      expect(first(first(row, "trPr"), "cantSplit")).toBeDefined();
  });
});

describe("Word pagination", () => {
  it("groups a figure with its own caption while allowing the next paragraph to flow", async () => {
    // jsdom cannot decode the image. The same paragraph properties apply
    // when the renderer substitutes an accessible figure description.
    const { main } = await exported(
      '<figure><svg aria-label="Trajectory"><circle r="1"/></svg><figcaption>Flight path</figcaption></figure><p>Conclusion</p>',
    );
    const [, figure, caption, body] = all(main, "p");
    expect(first(figure, "keepNext")).toBeDefined();
    expect(caption.textContent).toBe("Flight path");
    expect(val(caption, "pStyle")).toBe("Exportercaption");
    expect(first(caption, "keepNext")).toBeUndefined();
    expect(body.textContent).toBe("Conclusion");
  });
  it("keeps a table's leading caption attached to its table", async () => {
    const { main } = await exported(
      measurements.replace(
        "<table>",
        "<table><caption>Table 1. Samples</caption>",
      ),
    );
    const caption = first(main, "tbl").previousElementSibling!;
    expect(caption.textContent).toBe("Table 1. Samples");
    expect(val(caption, "pStyle")).toBe("Exportercaption");
    expect(first(caption, "keepNext")).toBeDefined();
  });
  it("enables widow control for body, quote, code, captions, tables and prompts", async () => {
    const { styles } = await exported(measurements);
    for (const name of [
      "Normal",
      "Exporterquote",
      "Exportercode",
      "Exportercaption",
      "Exportertable",
      "Exporterprompt",
    ]) {
      const props = first(style(styles, name), "pPr");
      expect(first(props, "widowControl")).toBeDefined();
      expect(first(props, "keepNext")).toBeUndefined();
    }
  });
  it("gives each heading a native outline level and keeps it with subsequent text", async () => {
    const { main, styles } = await exported(
      [1, 2, 3, 4, 5, 6]
        .map(
          (i) => "<h" + i + ">Topic " + i + "</h" + i + "><p>Explanation</p>",
        )
        .join(""),
    );
    expect(first(style(styles, "Title"), "keepNext")).toBeDefined();
    for (let level = 1; level <= 6; level++) {
      const heading = all(main, "p").find(
        (p) => p.textContent === "Topic " + level,
      )!;
      const linked = style(styles, val(heading, "pStyle")!);
      expect(val(linked, "outlineLvl")).toBe(String(level - 1));
      expect(first(linked, "keepNext")).toBeDefined();
      expect(first(linked, "widowControl")).toBeDefined();
    }
  });
});

describe("format compatibility", () => {
  it("upgrades previously exported presets without resetting their typography or view", async () => {
    const legacy = defaultFormat(2);
    delete legacy.minEquationSize;
    delete legacy.diagramMode;
    delete legacy.equationFallback;
    legacy.webLayout = true;
    legacy.styles.table.font = "Verdana";
    const migrated = validateFormat(legacy);
    expect(migrated).toMatchObject({
      minEquationSize: 9,
      diagramMode: "print",
      equationFallback: "image",
      webLayout: true,
      styles: legacy.styles,
    });
    const { settings } = await exported(measurements, migrated);
    expect(val(settings, "view")).toBe("web");
  });
  it("round trips alternate diagram and fallback choices across the full allowed equation-size range", () => {
    for (const [diagramMode, minEquationSize] of [
      ["original", 6],
      ["print", 10.5],
      ["grayscale", 24],
    ] as const) {
      const format: Format = {
        ...defaultFormat(4),
        equationFallback: "source",
        diagramMode,
        minEquationSize,
      };
      expect(validateFormat(JSON.parse(JSON.stringify(format)))).toEqual(
        format,
      );
    }
  });
  it("rejects invalid minimum equation sizes even when typography is valid", () => {
    for (const minEquationSize of [5.99, 24.01, NaN, Infinity, "10", null])
      expect(() =>
        validateFormat({ ...defaultFormat(), minEquationSize }),
      ).toThrow(/invalid preset/i);
  });
  it("rejects unknown rendering choices instead of silently substituting defaults", () => {
    for (const patch of [
      { diagramMode: "external" },
      { diagramMode: 0 },
      { equationFallback: "discard" },
      { equationFallback: false },
    ])
      expect(() => validateFormat({ ...defaultFormat(), ...patch })).toThrow(
        /invalid preset/i,
      );
  });
  it("rejects invalid page fields including coerced booleans and nonphysical margins", () => {
    const format = defaultFormat();
    for (const patch of [
      { landscape: "false" },
      { size: "Tabloid" },
      { margin: -1 },
      { margin: 41 },
      { margin: "10" },
    ])
      expect(() =>
        validateFormat({ ...format, page: { ...format.page, ...patch } }),
      ).toThrow(/invalid preset/i);
  });
  it("discards unknown import fields and isolates the saved preset from later object mutations", () => {
    const expected = defaultFormat();
    const changed = structuredClone(expected);
    Object.assign(changed.styles.table, {
      href: "https://example.org",
      css: "background:red",
    });
    Object.assign(changed.page, { css: "@import" });
    const saved = validateFormat({ ...changed, oauth: { secret: "discard" } });
    changed.styles.table.size = 72;
    expect(saved).toEqual(expected);
  });
});
