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
// letter encoding. Only these synthetic inputs request italic atom names.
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
  '<mi mathvariant="normal">x&#x2063;y</mi>',
  '<mi mathvariant="normal">Γ&#x2066;</mi>',
  '<mi mathvariant="normal">ω&#x2061;</mi>',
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
  expect(inspect("<math><mi>sin</mi></math>")).toEqual([
    "\x1a\x19sin\x1b\x1e",
    [[1, "\\text"]],
  ]);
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

it("preserves normal Greek identifiers as symbols and exact ell beside an astral variable", () => {
  expect(slice(String.raw`\mathbf{x}+\Sigma+\Phi+\Omega+\ell`)).toEqual([
    "\x1a𝐱+\x1f+\x1f+\x1f+ℓ\x1e",
    [
      [4, "\\Sigma"],
      [6, "\\Phi"],
      [8, "\\Omega"],
    ],
  ]);
});
it("distinguishes Greek identifiers, operators, and inherited normal styling", () => {
  expect(
    inspect(
      '<math><mstyle mathvariant="normal"><mi>Σ</mi><mi>ℓ</mi></mstyle><mi>Σ</mi><mi>l</mi><mi mathvariant="script">l</mi></math>',
    ),
  ).toEqual(["\x1a\x1fℓΣl𝓁\x1e", [[1, "\\Sigma"]]]);
  expect(slice(String.raw`\Sigma+\sum_{i=1}^{n}x_i`)[1].slice(0, 2)).toEqual([
    [1, "\\Sigma"],
    [3, "\\sumab"],
  ]);
});
it.each([
  '<mi mathvariant="normal">l&#x200b;</mi>',
  '<mi mathvariant="normal">Φx&#x2060;</mi>',
  '<mo mathvariant="normal">ℓ</mo>',
  '<mo mathvariant="normal">φ</mo>',
])("does not infer Greek or ell support from a similar token: %s", (xml) => {
  expect(() => encode(xml)).toThrow(UnsupportedEquation);
});

it("emits one native binomial with top and bottom operands in order", () => {
  expect(slice(String.raw`\binom{n+1}{k-1}`)).toEqual([
    "\x1a\x19n+1\x1dk−1\x1b\x1e",
    [[1, "\\binomab"]],
  ]);
});
it("keeps nested binomials separate from ordinary fractions and parentheses", () => {
  const [text, fields] = slice(String.raw`\frac{\binom{n}{\binom{b}{c}}}{2}`);
  expect(text).toBe("\x1a\x19\x19n\x1d\x19b\x1dc\x1b\x1b\x1d2\x1b\x1e");
  expect(fields).toEqual([
    [1, "\\frac"],
    [2, "\\binomab"],
    [5, "\\binomab"],
  ]);
  expect(slice(String.raw`\left(\frac{n}{k}\right)`)[1]).toEqual([
    [1, "\\rbracelr"],
    [2, "\\frac"],
  ]);
});
const stack = '<mfrac linethickness="0px"><mi>n</mi><mi>k</mi></mfrac>';
const binomial =
  '<mrow><mo fence="true">(</mo>' + stack + '<mo fence="true">)</mo></mrow>';
it.each([
  stack,
  binomial.replace("0px", "0"),
  binomial.replace("0px", "0em"),
  binomial.replace("0px", "1px"),
  binomial.replace("<mfrac", '<mfrac bevelled="false"'),
  binomial.replace("(", "[").replace(")", "]"),
  binomial.replace("(", "{"),
  binomial.replace('fence="true"', 'fence="true" stretchy="false"'),
  binomial.replace('fence="true"', 'fence="true" lspace="0em"'),
  binomial.replaceAll(' fence="true"', ""),
  binomial.replace("<mfrac", "<mi>extra</mi><mfrac"),
  binomial.replace("<mi>n</mi>", "<mrow/>"),
  binomial.replace("<mi>k</mi>", ""),
  binomial.replace("<mi>k</mi>", "<mi>k</mi><mi>j</mi>"),
  binomial.replace("<mi>k</mi>", '<mi mathvariant="normal">x&#x2063;</mi>'),
  binomial.replace("<mrow>", '<mrow mathvariant="bold">'),
  binomial.replaceAll("mrow", "mstyle"),
])("refuses ambiguous or malformed stacked notation: %s", (xml) => {
  expect(() => encode(xml)).toThrow(UnsupportedEquation);
});

it.each(["x", "Γ", "ω", "l", "Φx", "Ω", "φ"])(
  "keeps upright %s literal inside a standalone Docs text function",
  (value) => {
    expect(
      inspect('<math><mi mathvariant="normal">' + value + "</mi></math>"),
    ).toEqual(["\x1a\x19" + value + "\x1b\x1e", [[1, "\\text"]]]);
  },
);
it("keeps literal text, mathematical symbols and variables distinct", () => {
  expect(
    inspect(
      '<math><mtext mathvariant="normal">Σ</mtext><mi mathvariant="normal">Σ</mi><mi>Σ</mi></math>',
    ),
  ).toEqual([
    "\x1a\x19Σ\x1b\x1fΣ\x1e",
    [
      [1, "\\text"],
      [4, "\\Sigma"],
    ],
  ]);
  expect(raw("<mi>s</mi><mi>i</mi><mi>n</mi>")).toBe("\x1asin\x1e");
  expect(
    raw(
      '<mrow mathvariant="normal"><mi>F</mi><mi>e</mi><mi mathvariant="italic">x</mi><mi>B</mi><mn>2</mn></mrow>',
    ),
  ).toBe("\x1a\x19Fe\x1b𝑥\x19B\x1b2\x1e");
});
it("retains literal punctuation, mixed text, digits and spacing without converting operators inside text", () => {
  expect(slice(String.raw`\text{(R)-2-butanol}`)).toEqual([
    "\x1a\x19(R)-2-butanol\x1b\x1e",
    [[1, "\\text"]],
  ]);
  expect(raw("<mtext>for&#xa0;odd&#xa0;</mtext><mi>n</mi>")).toBe(
    "\x1a\x19for\u00a0odd\u00a0\x1bn\x1e",
  );
  expect(raw("<mtext>→</mtext><mo>→</mo>")).toBe("\x1a\x19→\x1b\x1f\x1e");
});
it("coalesces upright names without swallowing unrelated application markers", () => {
  expect(slice(String.raw`\operatorname{rank}(A)+\dim(\ker A)=n`)).toEqual([
    "\x1a\x19rank\x1b(A)+\x19dim\x1b(\x19ker\x1bA)=n\x1e",
    [
      [1, "\\text"],
      [11, "\\text"],
      [17, "\\text"],
    ],
  ]);
  expect(slice(String.raw`\mathrm{A}\sin x`)).toEqual([
    "\x1a\x19A\x1b\x1fx\x1e",
    [
      [1, "\\text"],
      [4, "\\sin"],
    ],
  ]);
});
it("keeps upright text in a nested script with separate named symbols", () => {
  expect(slice(String.raw`S=k_{\mathrm B}\ln\Omega`)).toEqual([
    "\x1aS=\x19k\x1d\x19B\x1b\x1b\x1f\x1f\x1e",
    [
      [3, "\\subscript"],
      [6, "\\text"],
      [10, "\\ln"],
      [11, "\\Omega"],
    ],
  ]);
  expect(
    raw(binomial.replace("<mi>k</mi>", '<mi mathvariant="normal">x</mi>')),
  ).toBe("\x1a\x19n\x1d\x19x\x1b\x1b\x1e");
});
it("preserves upright atoms across native chemical scripts, coefficients and arrows", () => {
  expect(slice(String.raw`\mathrm{Na}^{+}`)).toEqual([
    "\x1a\x19\x19Na\x1b\x1d+\x1b\x1e",
    [
      [1, "\\superscript"],
      [2, "\\text"],
    ],
  ]);
  expect(slice(String.raw`\ce{2H2 + O2 -> 2H2O}`)[1]).toEqual([
    [3, "\\subscript"],
    [4, "\\text"],
    [11, "\\subscript"],
    [12, "\\text"],
    [18, "\\rightarrow"],
    [21, "\\subscript"],
    [22, "\\text"],
    [28, "\\text"],
  ]);
  const [text, functions] = slice(String.raw`\ce{NH4+ + OH- <=> NH3 + H2O}`);
  expect(text).toContain("⇌");
  expect(text).not.toContain("X");
  expect(functions[0]).toEqual([1, "\\subsuperscript"]);
  expect(functions[1]).toEqual([2, "\\text"]);
});
it.each([
  "<mtext>&#x2061;</mtext>",
  "<mtext>a&#x200b;b</mtext>",
  "<mtext>&#xfeff;</mtext>",
  "<mtext>&#x2028;</mtext>",
  "<mtext>abc&#x2028;x</mtext>",
  "<mtext>abc&#x202e;x</mtext>",
  "<mtext>abc&#x1d;x</mtext>",
  "<mtext>abc<mi>x</mi></mtext>",
  '<mi>foo</mi><mo mathvariant="normal">&#x2061;</mo>',
  '<mi mathvariant="italic">foo</mi><mo>&#x2061;</mo>',
  "<mi>foo</mi><mo>&#x2061;</mo><mo>&#x2061;</mo>",
])("rejects invalid literal text and malformed operator markers: %s", (xml) => {
  expect(() => encode(xml)).toThrow(UnsupportedEquation);
});

it("binds numeric isotope indices to an empty native base before the element", () => {
  expect(slice(String.raw`{}^{13}_{6}\mathrm{C}`)).toEqual([
    "\x1a\x19\x1d6\x1d13\x1b\x19C\x1b\x1e",
    [
      [1, "\\subsuperscript"],
      [8, "\\text"],
    ],
  ]);
  expect(slice("\\ce{^{14}_{6}C}")).toEqual(slice("{}^{14}_{6}\\mathrm{C}"));
  const source = formula("\\ce{^{14}_{6}C}", true, () => {}).mathml!;
  for (const damaged of [
    source.replace(">14<", ">15<"),
    source.replace("-1width", "-2width"),
    source.replace("mphantom>", 'mphantom style="color:red">'),
  ])
    expect(() => docsEquation(damaged)).toThrow(UnsupportedEquation);
});
it.each([
  "{}^a_b\\mathrm{C}",
  "{}^{14}_{6}x",
  "{}^1_2",
  "\\left.\\frac{\\partial u}{\\partial x}\\right|_{x=0}",
])("does not invent a base or substitute a short bar in %s", (tex) =>
  expect(() => slice(tex)).toThrow(UnsupportedEquation),
);
it("only elides KaTeX's exact invisible colon spacer", () => {
  const xml = formula("\\mathrm{Ne}\\colon 1s^2", true, () => {}).mathml!;
  expect(inspect(xml)[0]).toContain(":");
  for (const changed of [
    xml.replace("0.1111em", "0.5em"),
    xml.replace("0.3333em", "1em"),
    xml.replace('rspace="0.17em"', 'rspace="0.17em" xmlns="urn:foreign"'),
  ])
    expect(() => docsEquation(changed)).toThrow(UnsupportedEquation);
});
