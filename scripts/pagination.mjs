// In-memory Chromium fixtures. Compare each measured sheet count with a real
// browser PDF and check text, spatial bounds, tables and list continuations.
import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import assert from "node:assert/strict";
import { transform } from "esbuild";
import { readFileSync } from "node:fs";

const css = readFileSync("src/preview.css", "utf8");
const { code } = await transform(readFileSync("src/pagination.ts", "utf8"), {
  loader: "ts",
  format: "iife",
  globalName: "engine",
});
const words = "Data from the second observation support the linear model. ";
const paragraph = "<p>" + words.repeat(5) + "</p>";
const sequence = (count, fn) =>
  Array.from({ length: count }, (_, i) => fn(i)).join("");
const items = sequence(84, (i) => "<li><p>Observation " + i + "</p></li>");
const rows = sequence(
  90,
  (i) => "<tr><td>Sensor " + i + "</td><td>12.04</td></tr>",
);
const pairs = sequence(
  40,
  (i) =>
    '<tr><td rowspan="2">' +
    i +
    "</td><td>east</td></tr><tr><td>west</td></tr>",
);
const header =
  "<thead><tr><th colspan='2'>Sample</th></tr><tr><th>Index</th><th>Voltage</th></tr></thead>";
const table = (body) =>
  "<table>" + header + "<tbody>" + body + "</tbody></table>";
const image = (height) =>
  '<div class="illustration"><img width="320" alt="plot" src="data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="' +
      height +
      '"><path d="M0 5 L200 90" stroke="blue"/></svg>',
  ) +
  '"></div><p class="caption">Plot of the response</p>';
const spacer = '<p style="height:910px">Opening section</p>';
const repeated = paragraph.repeat(17);
const cases = [
  ["one paragraph", paragraph, { pages: 1 }],
  [
    "turn break",
    '<section><p>A</p></section><section class="page-break"><p>B</p></section>',
    { sections: true, pages: 2 },
  ],
  [
    "consecutive headings",
    spacer + "<h2>Group</h2><h3>Question</h3>" + paragraph,
    { pages: 2, together: ["h2", "h3", "section p:last-child"] },
  ],
  [
    "plot with caption",
    spacer + image(200),
    { pages: 2, together: [".illustration", ".caption"] },
  ],
  [
    "very tall illustration",
    image(2500),
    { pages: 1, together: [".illustration", ".caption"] },
  ],
  ["multi-page paragraph", "<p>" + words.repeat(250) + "</p>"],
  [
    "oversized code block",
    "<pre>" +
      sequence(128, (i) => "def f" + i + "(x): return x**2\n") +
      "</pre>",
  ],
  ["unbroken unicode", "<p>" + "👨‍🔬".repeat(4000) + "</p>"],
  [
    "continued ordered list",
    '<ol start="12">' + items + "</ol>",
    { list: true },
  ],
  [
    "nested ordered list",
    "<ul><li><p>Experiment</p><ol>" + items + "</ol></li></ul>",
  ],
  [
    "oversized list item",
    "<ol><li><p>" + words.repeat(220) + "</p></li><li><p>Next</p></li></ol>",
  ],
  ["long quotation", "<blockquote>" + repeated + "</blockquote>"],
  ["repeated multirow header", table(rows), { header: true }],
  ["rowspan grouping", table(pairs), { header: true, pairs: true }],
  [
    "indivisible table group",
    table(
      '<tr><td colspan="2"><p style="height:1360px">A</p></td></tr>' + rows,
    ),
    { header: true, scale: true },
  ],
  [
    "tall equation",
    '<div class="equation" style="height:1250px">Matrix</div>' + paragraph,
    { pages: 2, scale: true },
  ],
  ["small preview scale", repeated, { zoom: 0.34 }],
  ["A4 landscape", repeated, { landscape: true }],
  ["legal landscape", repeated, { landscape: true, size: "Legal", zoom: 0.59 }],
  ["letter wide margins", repeated, { size: "Letter", margin: 40 }],
  [
    "links and indivisible math",
    "<p>" +
      (
        '<a href="#example"><span>Study</span></a> <span class="formula"><b>α</b>²</span> ' +
        words
      ).repeat(140) +
      "</p>",
    { formulas: 140 },
  ],
  [
    "explicit multiple page breaks",
    sequence(
      4,
      (i) =>
        '<section class="page-break"><p>Experiment ' + i + "</p></section>",
    ),
    { sections: true, pages: 4 },
  ],
  ["unbroken CJK", "<p>" + "高等数学".repeat(3000) + "</p>"],
  ["long prompts", '<p class="prompt">' + words.repeat(180) + "</p>"],
  ["table without headers", "<table><tbody>" + rows + "</tbody></table>"],
  [
    "nested rich content",
    "<blockquote><ol><li><p>Experiment</p>" +
      table(rows) +
      "</li></ol></blockquote>",
    { header: true },
  ],
  [
    "oversized cell",
    table("<tr><td>Label</td><td><p>" + words.repeat(160) + "</p></td></tr>"),
    { header: true, noScale: true },
  ],
  [
    "oversized headed quote",
    "<blockquote><h2>Summary</h2><p>" + words.repeat(160) + "</p></blockquote>",
    { noScale: true },
  ],
  [
    "oversized list with heading",
    "<ol><li><h3>Method</h3><p>" + words.repeat(120) + "</p></li></ol>",
    { noScale: true },
  ],
];
const browser = await chromium.launch({
  channel: "chromium",
  headless: true,
  executablePath: process.env.CHROME,
});
const page = await browser.newPage();
let pages = 0;
try {
  for (const [name, content, options = {}] of cases) {
    const {
      size = "A4",
      landscape = false,
      zoom = 1,
      margin = 19,
      sections = false,
    } = options;
    const [w, h] =
      size === "A4" ? [210, 297] : [215.9, size === "Letter" ? 279.4 : 355.6];
    const [width, height] = landscape ? [h, w] : [w, h];
    await page.setContent(
      '<!doctype html><meta charset="utf-8"><style>' +
        css +
        "@page{size:" +
        size +
        " " +
        (landscape ? "landscape" : "portrait") +
        ";margin:0}.paper{font:11pt/1.35 Arial;--sheet:" +
        width +
        "mm;--height:" +
        height +
        "mm;--margin:" +
        margin +
        "mm}.paper p {margin:0 0 7pt}.sheet-wrap{transform:scale(" +
        zoom +
        ');transform-origin:0 0}</style><div class="sheet-wrap"><article class="paper">' +
        (sections ? content : "<section>" + content + "</section>") +
        "</article></div>",
    );
    await page.addScriptTag({ content: code });
    const result = await page.evaluate(
      async ({ margin, zoom, together }) => {
        const paper = document.querySelector(".paper");
        await Promise.all(
          Array.from(paper.querySelectorAll("img"), (img) => img.decode()),
        );
        await document.fonts.ready;
        const text = () => {
          const clone = paper.cloneNode(true);
          clone.querySelectorAll("thead").forEach((el) => el.remove());
          return clone.textContent;
        };
        const initial = text();
        const count = engine.paginate(paper);
        const sheets = Array.from(paper.children);
        const issues = [];
        for (const [i, sheet] of sheets.entries()) {
          const body = sheet.firstElementChild;
          const box = sheet.getBoundingClientRect();
          const rect = body.getBoundingClientRect();
          const pad = ((margin * 96) / 25.4) * zoom;
          if (!body.childElementCount) issues.push("empty sheet " + i);
          if (
            Math.abs(rect.left - box.left - pad) > 1 ||
            Math.abs(rect.top - box.top - pad) > 1 ||
            box.bottom - rect.bottom < pad - 1
          )
            issues.push("page margins " + i);
          if (body.scrollWidth > body.clientWidth + 1)
            issues.push("horizontal overflow " + i);
        }
        if (text() !== initial) issues.push("text changed");
        if (
          together &&
          new Set(
            together.map((selector) =>
              Array.from(paper.querySelectorAll(selector))
                .at(-1)
                ?.closest(".page-sheet"),
            ),
          ).size !== 1
        )
          issues.push("separated group");
        if (paper.querySelector(".formula:empty"))
          issues.push("empty inline equation");
        if (
          Array.from(paper.querySelectorAll("p")).some(
            (p) => !p.textContent.isWellFormed(),
          )
        )
          issues.push("broken unicode");
        return {
          count,
          issues,
          headers: paper.querySelectorAll("thead").length,
          tableCount: paper.querySelectorAll("table").length,
          even: Array.from(paper.querySelectorAll("tbody")).every(
            (t) => t.rows.length % 2 === 0,
          ),
          scaled: !!paper.querySelector("[data-scaled]"),
          formulas: paper.querySelectorAll(".formula").length,
          lists: Array.from(paper.querySelectorAll("ol"), (list) => [
            list.start,
            list.children.length,
          ]),
        };
      },
      { margin, zoom, together: options.together },
    );
    assert.deepEqual(result.issues, [], name + ": " + result.issues);
    if (options.pages) assert.equal(result.count, options.pages, name);
    else assert.ok(result.count > 1, name + " expected multiple sheets");
    if (options.header) assert.equal(result.headers, result.tableCount, name);
    if (options.pairs) assert.ok(result.even, name);
    if (options.scale) assert.ok(result.scaled, name);
    if (options.noScale) assert.ok(!result.scaled, name);
    if (options.formulas) assert.equal(result.formulas, options.formulas, name);
    if (options.list) {
      let next = 12;
      for (const [start, length] of result.lists) {
        assert.equal(start, next, name);
        next += length;
      }
      assert.equal(next, 96);
    }
    const pdf = await PDFDocument.load(
      await page.pdf({ preferCSSPageSize: true, printBackground: true }),
    );
    assert.equal(
      pdf.getPageCount(),
      result.count,
      name + " preview and print counts differ",
    );
    for (const sheet of pdf.getPages()) {
      assert.ok(
        Math.abs(sheet.getWidth() - (width * 72) / 25.4) < 2,
        name + " PDF width",
      );
      assert.ok(
        Math.abs(sheet.getHeight() - (height * 72) / 25.4) < 2,
        name + " PDF height",
      );
    }
    pages += result.count;
  }
  console.log(
    cases.length +
      " browser pagination cases passed, " +
      pages +
      " PDF pages checked.",
  );
} finally {
  await browser.close();
}
