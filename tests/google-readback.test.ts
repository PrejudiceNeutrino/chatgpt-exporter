import { expect, it } from "vitest";
import { checkConversion, describe } from "../src/google/source";
import {
  scan,
  checkFormatting,
  checkImport,
  type Fallbacks,
} from "../src/google/readback";
import type { Block, ExportDocument, Inline } from "../src/model";
import { defaultFormat } from "../src/presets";

const styles = defaultFormat().styles;
type Content = Parameters<typeof scan>[0];
function verify(
  blocks: Block[],
  content: Content,
  fallback: Fallbacks = { sourceEquations: [], imageEquations: [] },
) {
  const doc: ExportDocument = {
    title: "Lab",
    url: "",
    capturedAt: "",
    turns: [{ role: "assistant", id: "sample", warnings: [], blocks }],
  };
  const saved = scan([para("Lab\n"), ...content]);
  const description = describe(doc);
  const { matches, warnings } = checkConversion(
    description,
    saved.text,
    "fixture",
    fallback.sourceEquations,
  );
  return [
    ...warnings,
    ...checkFormatting(saved, matches, styles),
    ...checkImport(doc, saved, description, styles, fallback),
  ].join(" ");
}
const run = (content: string) => ({ textRun: { content } });
const para = (value: string) => ({ paragraph: { elements: [run(value)] } });
const text = (value: string): Inline => ({ type: "text", text: value });
const prose = (value: string): Block => ({
  type: "paragraph",
  children: [text(value)],
});
const math = (tex: string): Block => ({ type: "math", tex, display: true });
const href = "https://example.org/book";
const links: Block[] = [
  { type: "heading", level: 2, children: [text("Café 🌍")] },
  {
    type: "paragraph",
    children: [
      { type: "text", text: "page", href },
      { type: "text", text: "2", script: "sup" },
      { type: "text", text: "Ref", citation: true, href },
    ],
  },
];
const link = (content: string, url = href) => ({
  textRun: { content, textStyle: { link: { url } } },
});
it("tracks links across arbitrary run splits, canonical accents and UTF-16 offsets", () => {
  expect(
    verify(links, [
      {
        paragraph: {
          paragraphStyle: { namedStyleType: "HEADING_2" },
          elements: [run("Cafe\u0301 🌍\n")],
        },
      },
      {
        paragraph: {
          elements: [
            run(" \t"),
            link("p"),
            link("age"),
            {
              textRun: {
                content: "2",
                textStyle: { baselineOffset: "SUPERSCRIPT" },
              },
            },
            link("Re"),
            link("f"),
            run("\n"),
          ],
        },
      },
    ]),
  ).toBe("");
});
it("flags partially unlinked labels, redirected citations, heading loss and missing scripts without revealing targets", () => {
  const warnings = verify(links, [
    para("Café 🌍\n"),
    {
      paragraph: {
        elements: [
          link("pag"),
          run("e2"),
          link("Ref", "https://example.org/redirect"),
        ],
      },
    },
  ]);
  expect(warnings).toContain("hyperlink");
  expect(warnings).toContain("citation links");
  expect(warnings).toContain("heading styles");
  expect(warnings).toContain("subscripts or superscripts");
  expect(warnings).not.toMatch(/example\.org|Café|Ref/);
});
it("checks explicit typography and tolerates sub-point rounding", () => {
  const { body } = styles;
  const styled = (change: boolean) =>
    verify(
      [prose("result")],
      [
        {
          paragraph: {
            paragraphStyle: {
              alignment: change ? "END" : "START",
              lineSpacing: body.line * 100 + (change ? 20 : 0.1),
              spaceAbove: { magnitude: body.before },
              spaceBelow: { magnitude: body.after },
            },
            elements: [
              {
                textRun: {
                  content: "result",
                  textStyle: {
                    weightedFontFamily: {
                      fontFamily: change ? "Other" : body.font.toUpperCase(),
                    },
                    fontSize: { magnitude: body.size + (change ? 2 : 0.1) },
                  },
                },
              },
            ],
          },
        },
      ],
    );
  expect(styled(false)).toBe("");
  expect(styled(true)).toMatch(
    /font family.*font size.*alignment.*paragraph spacing/,
  );
});
it("flags changed text color, emphasis and unexpected script styling", () => {
  const blocks: Block[] = [
    {
      type: "paragraph",
      children: [{ type: "text", text: "H", bold: true, italic: true }],
    },
  ];
  const warnings = verify(blocks, [
    {
      paragraph: {
        elements: [
          {
            textRun: {
              content: "H",
              textStyle: {
                foregroundColor: { color: { rgbColor: { red: 1 } } },
                italic: false,
                bold: false,
                underline: true,
                strikethrough: true,
                baselineOffset: "SUPERSCRIPT",
              },
            },
          },
        ],
      },
    },
  ]);
  expect(warnings).toMatch(
    /text color.*bold.*italic.*strikethrough.*underline.*superscripts/,
  );
});
it("reports added or lost spaces across styled runs without flagging ordinary run splits", () => {
  const separated: Block = {
    type: "paragraph",
    children: [text("4"), text(" "), text("3")],
  };
  const joined: Block = { type: "paragraph", children: [text("4"), text("3")] };
  expect(verify([separated], [para("4 3")])).toBe("");
  expect(verify([joined], [para("43")])).toBe("");
  expect(verify([separated], [para("43")])).toContain("Spaces changed");
  expect(verify([joined], [para("4 3")])).toContain("Spaces changed");
});
it("keeps mathematical alphabets distinct while identifying added digits", () => {
  expect(() => verify([prose("ℝ")], [para("R")])).toThrow(/lost or changed/);
  expect(verify([prose("pH 7")], [para("pH 71")])).toContain(
    "additional body text",
  );
});
const table: Block = {
  type: "table",
  rows: [
    [
      { header: false, blocks: [prose("A")] },
      {
        header: false,
        blocks: [
          {
            type: "list",
            ordered: false,
            items: [
              [
                prose("B"),
                { type: "list", ordered: true, items: [[prose("C")]] },
              ],
            ],
          },
        ],
      },
    ],
  ],
};
const bullet = (content: string) => ({
  paragraph: { bullet: {}, elements: [run(content)] },
});
it("verifies lists inside table cells and flags changed dimensions and flattened tables with intact text", () => {
  const row = {
    tableCells: [
      { content: [para("A\n")] },
      { content: [bullet("B\n"), bullet("C\n")] },
    ],
  };
  const result = (columns: number) =>
    verify([table], [{ table: { columns, tableRows: [row] } }]);
  expect(result(2)).toBe("");
  expect(result(1)).toContain("dimensions");
  expect(verify([table], [para("A B C")])).toMatch(/table count.*list items/);
});
const formulas: Block[] = [
  math("x"),
  { type: "media", kind: "image", alt: "Test", data: "" },
  math("y"),
  math("z"),
  prose("z"),
];
const appendix = para(
  "Equation sources\n[1] \\[x\\]\n[2] \\[y\\]\n[3] \\[z\\]\n",
);
const fallback = { imageEquations: [2], sourceEquations: [3] };
const inline = { paragraph: { elements: [{ inlineObjectElement: {} }] } };
const equation = { paragraph: { elements: [{ equation: {} }] } };
const end = [para("[Equation source: z]\nz\n"), appendix];
it("expects one native equation, one original visual, one equation image and one literal fallback", () => {
  expect(verify(formulas, [equation, inline, inline, ...end], fallback)).toBe(
    "",
  );
  expect(verify(formulas, [equation, inline, ...end], fallback)).toContain(
    "missing visuals",
  );
  expect(verify(formulas, [inline, inline, inline, ...end], fallback)).toMatch(
    /missing or flattened.*additional inline/,
  );
});
it("flags reordered objects and changed display alignment even with matching counts", () => {
  expect(
    verify(formulas, [inline, equation, inline, ...end], fallback),
  ).toContain("order or type");
  const left = {
    paragraph: {
      ...equation.paragraph,
      paragraphStyle: { alignment: "START" },
    },
  };
  expect(verify(formulas, [left, inline, inline, ...end], fallback)).toContain(
    "display equation alignment",
  );
});
it("checks body fallback source independently of the appendix and never reuses it to satisfy missing prose", () => {
  const objects = [equation, inline, inline];
  expect(
    verify(formulas, [...objects, para("z\n"), appendix], fallback),
  ).toContain("Equation 3");
  expect(() =>
    verify(
      formulas,
      [...objects, para("[Equation source: z]\n"), appendix],
      fallback,
    ),
  ).toThrow(/lost or changed/);
});
