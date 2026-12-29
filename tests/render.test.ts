import { describe, expect, it, vi } from "vitest";
import * as copy from "../src/copy";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { renderDocx } from "../src/render";
import { toOmml } from "../src/render/math";
import { defaultFormat } from "../src/presets";
import { extractDocument } from "../src/extract";
import type { Block, ExportDocument, MathNode } from "../src/model";

const format = defaultFormat();
const equation = (tex: string): MathNode => ({
  type: "math",
  display: true,
  tex,
});
const renderMath = (tex: string) =>
  toOmml(equation(tex), format.styles.displayMath);
const input = (blocks: Block[]): ExportDocument => ({
  turns: [{ role: "assistant", id: "a1", warnings: [], blocks }],
  title: "A & B",
  url: "https://chatgpt.com/",
  capturedAt: new Date().toISOString(),
});
function parse(xml: string) {
  const tree = new DOMParser().parseFromString(xml, "application/xml");
  expect(tree.querySelector("parsererror")?.textContent).toBeUndefined();
  return tree;
}
async function unzip(blob: Blob, name?: string) {
  const reader = new FileReader();
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
  const bytes = new Uint8Array(buffer);
  if (name && process.env.SAVE_WORD_PROBE) {
    mkdirSync("artifacts", { recursive: true });
    writeFileSync("artifacts/" + name + ".docx", bytes);
  }
  const files = unzipSync(bytes);
  for (const [name, file] of Object.entries(files))
    if (/\.(xml|rels)$/.test(name)) parse(strFromU8(file));
  return (path = "word/document.xml") => strFromU8(files[path]);
}

describe("Native Word math", () => {
  it("preserves refused commands as source rather than a partial error label", async () => {
    const tex = String.raw`\href{https://example.org}{z}`;
    const result = await renderDocx(input([equation(tex)]), format);
    expect(result.warnings).toHaveLength(1);
    expect((await unzip(result.value))()).toContain(tex);
  });
  it("respects equation alignment and refuses to drop augmented matrix partitions", async () => {
    const right = defaultFormat();
    right.styles.displayMath.align = "right";
    const output = await renderDocx(
      input([
        equation("a=b"),
        {
          ...equation(""),
          mathml:
            '<math><mtable columnlines="solid"><mtr><mtd><mn>1</mn></mtd><mtd><mn>2</mn></mtd></mtr></mtable></math>',
        },
      ]),
      right,
    );
    const file = await unzip(output.value);
    expect(file()).toContain('<m:jc m:val="right"/>');
    expect(output.warnings).toHaveLength(1);
    expect(file()).toContain("[Equation source:");
  });
  it("places catalase above the arrow and preserves all molecular indices", async () => {
    const expressions = [
      String.raw`2H_2O_2 \xrightarrow{\text{catalase}} 2H_2O + O_2`,
      String.raw`\ce{2H2O2 ->[catalase] 2H2O + O2}`,
      String.raw`\ce{2H2O2 ->[\text{catalase}] 2H2O + O2}`,
      String.raw`\ce{H2 + I2 <=>[T][p] 2HI}`,
    ];
    const output = await renderDocx(input(expressions.map(equation)), format);
    expect(output.warnings).toEqual([]);
    const file = await unzip(output.value, "word-chemistry");
    const trees = parse(file()).getElementsByTagName("m:oMath");
    expect(trees.length).toBe(4);
    for (const tree of Array.from(trees).slice(0, 3)) {
      expect(tree.getElementsByTagName("m:limUpp")[0].textContent).toBe(
        "→catalase",
      );
      expect(
        Array.from(tree.getElementsByTagName("m:sSub"), (n) => n.textContent),
      ).toEqual(["H2", "O2", "H2", "O2"]);
      expect(tree.textContent?.replace(/\s/g, "")).toBe(
        "2H2O2→catalase2H2O+O2",
      );
    }
    expect(trees[3].getElementsByTagName("m:limLow")[0].textContent).toBe("⇌p");
    expect(trees[3].getElementsByTagName("m:limUpp")[0].textContent).toBe(
      "⇌pT",
    );
  });
  it("preserves nested limits, fractions, radicands and exponents", () => {
    const integral = renderMath(
      String.raw`\int_0^1\frac{x^2}{\sqrt[3]{1+x^2}}\,dx`,
    );
    expect(integral).toContain("<m:nary>");
    expect(integral).toContain('<m:chr m:val="∫"/>');
    expect(integral).toMatch(
      /<m:sub>.*>0<.*<m:sup>.*>1<.*<m:e><m:f><m:num><m:sSup>.*<m:den><m:rad>.*<m:deg>.*>3</,
    );
    expect(renderMath(String.raw`\lim_{x\to0}\frac{\sin x}{x}`)).toContain(
      "<m:limLow>",
    );
    expect(renderMath(String.raw`\sum_{i=1}^n i^2`)).toContain(
      '<m:chr m:val="∑"/>',
    );
  });
  it("preserves determinants, piecewise braces and matrix cell order", () => {
    const math = renderMath(String.raw`\begin{vmatrix}a&b\\c&d\end{vmatrix}`);
    expect(math).toContain('<m:begChr m:val="|"/>');
    expect(math).toContain('<m:endChr m:val="|"/>');
    expect(math).toMatch(
      /<m:mr><m:e>.*>a<.*<m:e>.*>b<.*<m:mr><m:e>.*>c<.*<m:e>.*>d</,
    );
    const cases = renderMath(
      String.raw`\begin{cases}x&x>0\\0&x\le0\end{cases}`,
    );
    expect(cases).toContain('<m:begChr m:val="{"/><m:endChr m:val=""/>');
    expect(cases.match(/<m:mr>/g)).toHaveLength(2);
  });
  it("attaches mhchem indices and charges to actual atoms", () => {
    const reaction = renderMath(String.raw`\ce{2H2 + O2 -> 2H2O}`);
    expect(reaction).not.toContain(">X<");
    expect(reaction.match(/<m:sSub>/g)).toHaveLength(3);
    expect(reaction).toMatch(/<m:sSub><m:e>.*>H<.*<m:sub>.*>2<.*>→</);
    expect(renderMath(String.raw`\ce{Fe^3+}`)).toMatch(
      /<m:sSup><m:e>.*>F<.*>e<.*<m:sup>.*>3<.*>\+</,
    );
    expect(renderMath(String.raw`\vec{r}`)).toContain(
      '<m:chr m:val="\u20d7"/>',
    );
  });
  it("handles standalone MathML and exposes unsupported source", async () => {
    const source =
      '<math><menclose notation="circle"><mi>z</mi></menclose></math>';
    const result = await renderDocx(
      input([
        { ...equation(""), mathml: "<math><mi>x</mi></math>" },
        { ...equation(""), mathml: source },
        equation("\\unknown{a}"),
        {
          type: "paragraph",
          children: [
            { type: "text", text: "A\u0000B & C", href: "javascript:alert(1)" },
          ],
        },
      ]),
      format,
    );
    const file = await unzip(result.value);
    expect(result.warnings).toHaveLength(2);
    expect(file().match(/<m:oMath>/g)).toHaveLength(1);
    expect(parse(file()).documentElement.textContent).toContain(
      "[Equation source: " + source + "]",
    );
    expect(file()).toContain("\\unknown{a}");
    expect(file()).toContain("A�B &amp; C");
    expect(file("word/_rels/document.xml.rels")).not.toContain("javascript:");
  });
});

it("creates a well-formed Word package for the shared science corpus", async () => {
  const root = new DOMParser().parseFromString(
    readFileSync("tests/fixtures/science.html", "utf8"),
    "text/html",
  );
  const data = extractDocument(root);
  const output = await renderDocx(data, { ...format, webLayout: true });
  const file = await unzip(output.value, "word-fixture");
  // jsdom cannot decode the illustration. The SVG source survives either way.
  expect(file("customXml/item1.xml")).toContain("&lt;svg");
  expect(output.warnings.filter((w) => !w.includes("illustration"))).toEqual(
    [],
  );
  expect(file()).toContain('<w:gridSpan w:val="2"/>');
  expect(file()).toContain('<w:vMerge w:val="restart"/>');
  expect(file()).toContain('<w:vMerge w:val="continue"/>');
  expect(file()).toContain('<w:ilvl w:val="1"/>');
  expect(file()).toContain('<w:pStyle w:val="Heading2"/>');
  expect(file("word/numbering.xml")).toContain('<w:startOverride w:val="2"/>');
  expect(file("word/_rels/document.xml.rels")).toContain(
    "https://example.org/reference",
  );
  expect(file("word/settings.xml")).toContain('<w:view w:val="web"/>');
  expect(file().match(/<m:oMath>/g)).toHaveLength(9);
  expect(file().match(/<m:m>/g)).toHaveLength(3);
  expect(file()).not.toContain("duplicate");
  expect(file()).toContain(">∂<");
  expect(file()).toContain(">→<");
  const sources = parse(file("customXml/item1.xml"));
  expect(sources.querySelectorAll("equation")).toHaveLength(9);
  expect(sources.querySelectorAll("turn")).toHaveLength(4);
  expect(sources.querySelector("equation tex")?.textContent).toBe("x^2");
  expect(sources.querySelector("equation mathml")?.textContent).toContain(
    "<msup>",
  );
});

it("keeps a matrix editable in Word and respects explicit source fallback on Drive", async () => {
  const matrix = String.raw`\begin{bmatrix}1&2\\3&4\end{bmatrix}`;
  const doc = input([equation("x^2"), equation(matrix)]);
  const word = await renderDocx(doc, format);
  expect((await unzip(word.value))()).toContain("<m:m>");
  const upload = await renderDocx(
    doc,
    { ...format, equationFallback: "source" },
    "docs",
  );
  const xml = (await unzip(upload.value))();
  expect(xml).toContain("<m:sSup>");
  expect(xml).toContain("[Equation source:");
  expect(upload.equationImages).toBe(0);
  expect(upload.imageEquations).toEqual([]);
  expect(upload.sourceEquations).toEqual([2]);
  expect(upload.warnings.join(" ")).toContain("Equation 2");
});

it("reports separate 1-based indices when only one fallback can be drawn", async () => {
  // jsdom has no image decoder. The packaged browser check exercises real
  // PNG production. Here the second decode intentionally fails.
  const png = vi
    .spyOn(copy, "equationPng")
    .mockResolvedValue(new Blob(["bytes"], { type: "image/png" }));
  vi.stubGlobal(
    "createImageBitmap",
    vi
      .fn()
      .mockResolvedValueOnce({ width: 180, height: 60, close: vi.fn() })
      .mockRejectedValueOnce(new Error("Synthetic decode failure")),
  );
  vi.stubGlobal(
    "Image",
    class {
      async decode() {}
    },
  );
  try {
    const matrix = String.raw`\begin{bmatrix}1&2\\3&4\end{bmatrix}`;
    const upload = await renderDocx(
      input([equation("x"), equation(matrix), equation("t"), equation(matrix)]),
      format,
      "docs",
    );
    expect(upload.imageEquations).toEqual([2]);
    expect(upload.sourceEquations).toEqual([4]);
    expect(upload.equationImages).toBe(1);
  } finally {
    vi.unstubAllGlobals();
    png.mockRestore();
  }
});
