import { it, expect } from "vitest";
import { docsEquation, UnsupportedEquation } from "../src/docs-clipboard";
import { formula } from "../src/extract/math";

function slice(tex: string) {
  const xml = formula(tex, true, () => {}).mathml!;
  const { resolved } = JSON.parse(JSON.parse(docsEquation(xml)).data);
  const fields = resolved.dsl_styleslices.find(
    (entry: { stsl_type: string }) => entry.stsl_type === "equation_function",
  ).stsl_styles;
  return [
    resolved.dsl_spacers,
    fields.flatMap((f: { eqfs_c: string } | null, i: number) =>
      f ? [[i, f.eqfs_c]] : [],
    ),
  ];
}
it("places derivative functions at the UTF-16 offsets read back from Docs", () => {
  expect(slice("\\frac{\\partial u}{\\partial t}=\\sqrt{x^2+y_1}")).toEqual([
    "\x1a\x19\x1fu\x1d\x1ft\x1b=\x19\x19x\x1d2\x1b+\x19y\x1d1\x1b\x1b\x1e",
    [
      [1, "\\frac"],
      [2, "\\partial"],
      [5, "\\partial"],
      [9, "\\sqrt"],
      [10, "\\superscript"],
      [16, "\\subscript"],
    ],
  ]);
});
it("keeps bounds and integral body separate", () => {
  expect(slice("\\int_0^1 x^2\\,dx=\\frac{1}{3}")[1]).toEqual([
    [1, "\\intab"],
    [6, "\\superscript"],
    [15, "\\frac"],
  ]);
});
it("maps chemical scripts to atoms without phantom text", () => {
  expect(slice("\\ce{2H2 + O2 -> 2H2O}")[1]).toEqual([
    [3, "\\subscript"],
    [9, "\\subscript"],
    [14, "\\rightarrow"],
    [17, "\\subscript"],
  ]);
});
it.each([
  "\\begin{bmatrix}1&2\\\\3&4\\end{bmatrix}",
  "\\begin{cases}x&x>0\\\\0&x<0\\end{cases}",
  "\\xrightarrow{heat}",
])("rejects unsupported %s before copying", (tex) =>
  expect(() => slice(tex)).toThrow(UnsupportedEquation),
);
