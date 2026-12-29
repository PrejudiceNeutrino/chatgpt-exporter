import { it, expect } from "vitest";
import {
  copyDocs,
  docsMime,
  docsEquation,
  UnsupportedEquation,
} from "../src/docs-clipboard";
import { formula } from "../src/extract/math";

function slice(tex: string) {
  return inspect(formula(tex, true, () => {}).mathml!);
}
// Isolate the structural mhchem binding from the separately tested upright
// letter limitation. Only these synthetic inputs request italic atom names.
function chemicalScripts(tex: string) {
  return inspect(
    formula(tex, true, () => {}).mathml!.replaceAll(
      ' mathvariant="normal"',
      "",
    ),
  );
}
function inspect(xml: string) {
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
  expect(chemicalScripts("\\ce{2H2 + O2 -> 2H2O}")[1]).toEqual([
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

const encode = (content: string) =>
  docsEquation("<math>" + content + "</math>");
const raw = (content: string) =>
  JSON.parse(JSON.parse(encode(content)).data).resolved.dsl_spacers;
it("encodes contrasting mathematical alphabets without normalizing their glyphs", () => {
  expect(
    slice(
      "\\mathbf{x},\\quad x,\\quad\\mathbb{R},\\quad R,\\quad\\mathcal{H},\\quad H",
    )[0],
  ).toBe("\x1a𝐱, x, ℝ, R, ℋ, H\x1e");
  expect(
    raw(
      '<mi mathvariant="italic">h</mi><mi mathvariant="bold-italic">ω</mi><mi mathvariant="double-struck">CZ</mi><mn mathvariant="bold">12</mn>',
    ),
  ).toBe("\x1aℎ𝝎ℂℤ𝟏𝟐\x1e");
});
it.each(["\\neq", "\\ne", "\u2260"])(
  "encodes %s as the Docs not-equal command after a bold F",
  (op) => {
    expect(slice("\\mathbf{F} " + op + " F")).toEqual([
      "\x1a\u{1d405}\x1fF\x1e",
      [[3, "\\ne"]],
    ]);
  },
);
it("inherits mstyle and row variants and indexes functions after astral glyphs in UTF-16 units", () => {
  expect(
    raw(
      '<mstyle mathvariant="bold"><mrow><mi>x</mi><mi mathvariant="script">H</mi></mrow></mstyle>',
    ),
  ).toBe("\x1a𝐱ℋ\x1e");
  expect(slice("\\mathbf{x}+\\frac{a}{b}")[1]).toEqual([[4, "\\frac"]]);
});
it("distinguishes the nth root index from its radicand across nested scripts and fractions", () => {
  expect(slice("\\sqrt[3]{\\frac{a_i^2}{\\frac{b}{c}}}")[0]).toBe(
    "\x1a\x193\x1d\x19\x19a\x1di\x1d2\x1b\x1d\x19b\x1dc\x1b\x1b\x1b\x1e",
  );
});
it("keeps vector, hat, dot, double-dot and overbar operations distinct", () => {
  const [text, fields] = slice(
    "\\vec{a}+\\hat b+\\dot x+\\ddot x+\\bar x+\\overline{XY}",
  );
  expect(text).toContain("\x19x\x1b+\x19x\x1b+\x19x\x1b");
  expect(fields.map((f: [number, string]) => f[1])).toEqual([
    "\\vec",
    "\\hat",
    "\\dot",
    "\\ddot",
    "\\bar",
    "\\overline",
  ]);
});
it("retains both chemical indices and avoids consuming earlier function markers", () => {
  const [text, fields] = chemicalScripts("\\ce{NH4+ + OH- <=> NH3 + H2O}");
  expect(text).toContain("\x19NH\x1d4\x1d+\x1b");
  expect(text).toContain("⇌");
  expect(text).not.toContain("X");
  expect(fields[0]).toEqual([1, "\\subsuperscript"]);
});
it("keeps contour bounds separate and preserves multiple integral signs", () => {
  const [text, fields] = slice("\\oint_C f+\\iint_D g+\\iiint_V h");
  expect(fields[0]).toEqual([1, "\\ointab"]);
  expect(text).toContain("\x19∬\x1dD\x1b");
  expect(text).toContain("\x19∭\x1dV\x1b");
});
it("never substitutes a named operator for a composite script base containing that symbol", () => {
  expect(raw("<msub><msqrt><mo>∑</mo></msqrt><mi>i</mi></msub>")).toBe(
    "\x1a\x19\x19∑\x1b\x1di\x1b\x1e",
  );
});
it.each([
  '<mi mathvariant="unknown">x</mi>',
  '<mi mathvariant="normal">x</mi>',
  '<mi mathvariant="normal">Γ</mi>',
  '<mi mathvariant="normal">ω</mi>',
  '<mi mathvariant="script">δ</mi>',
  '<mi mathcolor="#ff0000">x</mi>',
  "<msup><mi>x</mi><mn>2</mn><mn>3</mn></msup>",
  "<msubsup><mo>∑</mo><mn>1</mn></msubsup>",
  "<mfrac><mi>x</mi><mrow/></mfrac>",
  '<mfrac linethickness="0"><mi>x</mi><mi>y</mi></mfrac>',
  '<mfrac bevelled="true"><mi>x</mi><mi>y</mi></mfrac>',
  "<semantics><mi>x</mi><mi>y</mi></semantics>",
  "<mroot><mi>x</mi></mroot>",
  "<mrow>lost<mi>x</mi></mrow>",
  "<mi><mover><mi>x</mi><mi>y</mi></mover></mi>",
  "<msqrt/>",
  '<mspace width="1em"><mi>x</mi></mspace>',
  '<mpadded width="0px"><mi>x</mi></mpadded>',
  "<mover><mi>x</mi><mrow/></mover>",
  '<mover accent="true"><mi>x</mi><msqrt><mo>^</mo></msqrt></mover>',
  '<mstyle scriptlevel="2"><mi>x</mi></mstyle>',
  '<mi xmlns="urn:unknown">x</mi>',
  "<mi>x&#x2063;y</mi>",
  "<mo>sin</mo>",
  "<mi>x</mi><mo>&#x2061;</mo>",
  '<mi style="font-weight:bold">x</mi>',
  "<mi>x</mi><mphantom><mi>y</mi></mphantom>",
  "<msub><mrow/><mi>x</mi></msub>",
])("fails closed for math that could otherwise silently change: %s", (xml) => {
  expect(() => encode(xml)).toThrow(UnsupportedEquation);
});
it.each([
  "\\ce{2H2 + O2 -> 2H2O}",
  "\\ce{NH4+ + OH- <=> NH3 + H2O}",
  "\\mathrm{Na}^{+}",
  "\\ce{A <<=> B}",
  "\\ce{A <=>> B}",
  "\\ce{H2O ->[heat] H2 + O2}",
  "\\mathrm{A+B}\\overset{k_f}{\\underset{k_r}{\\rightleftharpoons}}\\mathrm C",
  "\\begin{aligned}x&=2\\\\y&=3\\end{aligned}",
  "\\begin{vmatrix}1&2\\\\3&4\\end{vmatrix}",
])(
  "blocks a nonrepresentable layout before it reaches the clipboard: %s",
  (tex) => {
    expect(() => slice(tex)).toThrow(UnsupportedEquation);
  },
);
it("writes only native data and detects clipboard rejection", () => {
  const original = Object.getOwnPropertyDescriptor(document, "execCommand");
  const values = new Map<string, string>();
  let accept = true;
  let calls = 0;
  Object.defineProperty(document, "execCommand", {
    configurable: true,
    value: () => {
      calls++;
      const event = new Event("copy", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", {
        value: {
          getData: (name: string) => values.get(name) ?? "",
          clearData: () => values.clear(),
          setData: (name: string, data: string) => {
            if (accept) values.set(name, data);
          },
        },
      });
      document.dispatchEvent(event);
      return true;
    },
  });
  try {
    const xml = "<math><mi>y</mi></math>";
    expect(() => copyDocs("<math><mtable/></math>", "fallback")).toThrow(
      UnsupportedEquation,
    );
    expect(calls).toBe(0);
    copyDocs(xml, "fallback");
    expect([...values.keys()]).toEqual([docsMime]);
    expect(values.get(docsMime)).toBe(docsEquation(xml));
    accept = false;
    expect(() => copyDocs(xml, "fallback")).toThrow(/Clipboard unavailable/);
  } finally {
    if (original) Object.defineProperty(document, "execCommand", original);
    else Reflect.deleteProperty(document, "execCommand");
  }
});

it("uses upright Docs function symbols only with a function application marker", () => {
  for (const name of ["sin", "cos", "tan", "ln", "log", "exp"]) {
    expect(slice("\\" + name + " x")).toEqual([
      "\x1a\x1fx\x1e",
      [[1, "\\" + name]],
    ]);
  }
  expect(() => inspect("<math><mi>sin</mi></math>")).toThrow(
    UnsupportedEquation,
  );
  expect(slice("\\Delta+\\hbar")[1]).toEqual([
    [1, "\\Delta"],
    [3, "\\hbar"],
  ]);
});

it("preserves limit operands and enclosing delimiters", () => {
  expect(slice(String.raw`\lim_{x\to 0}x`)).toEqual([
    "\x1a\x19x\x1d0\x1bx\x1e",
    [[1, "\\limab"]],
  ]);
  expect(
    slice(String.raw`\left(\left[\frac{1}{x}\right]\right)`)[1].map(
      (pair: [number, string]) => pair[1],
    ),
  ).toEqual(["\\rbracelr", "\\sbracelr", "\\frac"]);
  expect(() => slice(String.raw`\left(x\right]`)).toThrow(UnsupportedEquation);
});
