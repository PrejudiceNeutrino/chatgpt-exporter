import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  extractDocument,
  extractSelection,
  messageElements,
  messageId,
  readMath,
  sanitizeSvg,
} from "../src/extract";
import { splitMath } from "../src/extract/math";
import type { MathNode } from "../src/model";
import katex from "katex";

const fixture = readFileSync("tests/fixtures/science.html", "utf8");
function extract(body: string) {
  const doc = new DOMParser().parseFromString(
    '<div data-message-author-role="assistant">' + body + "</div>",
    "text/html",
  );
  return extractDocument(doc).turns[0];
}
describe("ChatGPT extraction", () => {
  it("separates an editable prompt from an answer with an anonymous action row", () => {
    const doc = new DOMParser().parseFromString(
      `
      <article><div class="markdown">Question</div>
        <div><button aria-label="Copy"></button><button aria-label="Edit"></button></div>
      </article>
      <article><div><p>First line</p><p>Last line</p></div>
        <div><button aria-label="Copy"></button><button>Share</button></div>
      </article>`,
      "text/html",
    );
    const turns = extractDocument(doc).turns;
    expect(turns.map((t) => t.role)).toEqual(["user", "assistant"]);
    expect(JSON.stringify(turns[1])).toContain("First line");
    expect(JSON.stringify(turns[1])).toContain("Last line");
    expect(JSON.stringify(turns[1])).not.toContain("Question");
  });
  it("handles alternate turn markers and standalone markdown without duplicates", () => {
    const doc = new DOMParser().parseFromString(
      '<main><div data-turn="user"><div data-testid="user-message">Prompt</div></div><article data-turn="assistant"><div class="markdown">One</div></article><article><div class="markdown">Two</div></article><aside><div class="markdown">Ignore</div></aside></main>',
      "text/html",
    );
    expect(extractDocument(doc).turns.map((t) => t.role)).toEqual([
      "user",
      "assistant",
      "assistant",
    ]);
  });
  it("offers explicit highlighted text when the layout is unknown", () => {
    document.body.innerHTML = "<main><p>Chosen</p><p>Unselected</p></main>";
    const selection = window.getSelection()!;
    selection.selectAllChildren(document.querySelector("p")!);
    expect(extractSelection(selection)?.blocks).toEqual([
      { type: "paragraph", children: [{ type: "text", text: "Chosen" }] },
    ]);
    selection.removeAllRanges();
    document.body.replaceChildren();
  });
  it("preserves ordered turns, styling, citations, code, nested numbering and spans", () => {
    const source = new DOMParser().parseFromString(fixture, "text/html");
    const doc = extractDocument(source);
    expect(doc.title).toBe("Laboratory notebook");
    expect(doc.turns.map((t) => t.id)).toEqual(["q1", "a1", "q2", "a2"]);
    expect(doc.turns.flatMap((t) => t.warnings)).toEqual([]);
    const [, first, , second] = doc.turns;
    expect(first.blocks[0]).toMatchObject({
      type: "heading",
      level: 2,
      children: [{ text: "Calculus & dynamics" }],
    });
    expect(first.blocks[1]).toMatchObject({
      type: "paragraph",
      children: [
        { text: "For " },
        {
          type: "math",
          display: false,
          tex: "x^2",
          mathml: expect.stringContaining("<msup>"),
        },
        { text: " use " },
        { bold: true, text: "integration" },
        { text: " and " },
        { italic: true, text: "limits" },
        { text: "." },
      ],
    });
    expect(first.blocks.find((b) => b.type === "list")).toMatchObject({
      ordered: true,
      start: 2,
      items: [
        [
          { type: "paragraph" },
          {
            type: "list",
            ordered: false,
            items: [[{ type: "paragraph" }], [{ type: "paragraph" }]],
          },
        ],
        [{ type: "paragraph" }],
      ],
    });
    expect(first.blocks.find((b) => b.type === "quote")).toMatchObject({
      blocks: [
        {
          type: "paragraph",
          children: [
            { text: "Check the " },
            { href: "https://example.org/reference" },
            { text: " " },
            { citation: true, href: "https://example.org/paper" },
            { text: "." },
          ],
        },
      ],
    });
    expect(first.blocks.at(-1)).toMatchObject({
      type: "code",
      language: "python",
      text: "def flux(D, grad):\n    return -D * grad",
    });
    const table = second.blocks.find((b) => b.type === "table");
    expect(table?.rows[0]).toMatchObject([
      { header: true, rowSpan: 2 },
      { header: true, colSpan: 2 },
    ]);
    expect(table?.rows[2][2].blocks[0]).toMatchObject({
      children: [{ type: "math", tex: "V_0" }],
    });
    expect(second.blocks.at(-2)).toMatchObject({
      type: "media",
      kind: "svg",
      width: 400,
      height: 145,
      data: expect.stringContaining('stroke="#007b73"'),
    });
    expect(second.blocks.at(-1)).toMatchObject({ type: "caption" });
    expect(JSON.stringify(doc)).not.toContain("duplicate");
  });
  it("generates presentation MathML from TeX including matrices, cases and mhchem", () => {
    const doc = extractDocument(
      new DOMParser().parseFromString(fixture, "text/html"),
    );
    const math = doc.turns.flatMap((t) =>
      t.blocks.filter((b): b is MathNode => b.type === "math"),
    );
    expect(math).toHaveLength(6);
    expect(math.every((m) => m.display && m.mathml?.startsWith("<math"))).toBe(
      true,
    );
    expect(math[0].mathml).toContain("<msqrt>");
    expect(math[1].mathml).toContain("∑");
    expect(math[2].mathml).toContain("∂");
    expect(math[3].mathml?.match(/<mtable /g)).toHaveLength(2);
    expect(math[4].tex).toContain("x<0");
    expect(math[5].tex).toBe(String.raw`\ce{2H2 + O2 -> 2H2O}`);
    expect(math[5].mathml).toContain("→");
    expect(math[5].mathml).toContain("<msub>");
  });
  it("captures real KaTeX once and exposes its original source for hover copy", () => {
    const tex = String.raw`\frac{x+1}{2}`;
    const html = katex.renderToString(tex, { displayMode: true });
    document.body.innerHTML = html;
    expect(
      readMath(document.querySelector(".katex-html :is(.base,.katex-base)")!),
    ).toMatchObject({ display: true, tex });
    expect(extract(html).blocks).toMatchObject([
      { type: "math", display: true, tex },
    ]);
    expect(extract('<span data-math="a^2">other</span>').blocks).toMatchObject([
      { children: [{ type: "math", tex: "a^2" }] },
    ]);
  });
  it("preserves unknown TeX, MathML without annotations, and code verbatim", () => {
    const turn = extract(
      String.raw`<p>\(\Unsupported{z}\)<math><mi>x</mi></math></p><pre><button>Copy</button><code>$x$</code></pre>`,
    );
    expect(turn.blocks).toMatchObject([
      {
        children: [
          { type: "math", tex: "\\Unsupported{z}", mathml: undefined },
          {
            type: "math",
            tex: "",
            mathml: expect.stringContaining("<mi>x</mi>"),
          },
        ],
      },
      { type: "code", text: "$x$" },
    ]);
    expect(turn.warnings).toHaveLength(2);
  });
  it("leaves currency, escaped delimiters and incomplete input unchanged", () => {
    const input = String.raw`US $5 and $7 or \$8, $x^2$, \[p\], \(missing`;
    expect([...splitMath(input, () => {})]).toMatchObject([
      String.raw`US $5 and $7 or \$8, `,
      { tex: "x^2", display: false },
      ", ",
      { tex: "p", display: true },
      ", \\(missing",
    ]);
  });
  it("retains refused commands as source and unsupported MathML as literal code", () => {
    const turn = extract(
      String.raw`<p>\(\href{https://example.org}{x}\)<math><unknown>z</unknown></math></p>`,
    );
    expect(turn.blocks).toMatchObject([
      {
        children: [
          {
            type: "math",
            tex: "\\href{https://example.org}{x}",
            mathml: undefined,
          },
          {
            type: "text",
            code: true,
            text: expect.stringContaining("<unknown>z</unknown>"),
          },
        ],
      },
    ]);
    expect(turn.warnings).toHaveLength(2);
  });
  it("preserves inline scripts and extracts one annotated MathJax tree", () => {
    const turn = extract(
      '<p>H<sub>2</sub>O<br><s>old</s> <u>water</u></p><mjx-container display="true"><mjx-math>duplicate</mjx-math><mjx-assistive-mml><math><semantics><mi>y</mi><annotation encoding="application/x-tex">y</annotation></semantics></math></mjx-assistive-mml></mjx-container>',
    );
    expect(turn.blocks).toMatchObject([
      {
        children: [
          { text: "H" },
          { script: "sub", text: "2" },
          { text: "O" },
          { type: "break" },
          { strike: true },
          { text: " " },
          { underline: true },
        ],
      },
      { type: "math", display: true, tex: "y" },
    ]);
  });
  it("ignores injection controls and removes unsafe URLs without removing their labels", () => {
    const turn = extract(
      '<base href="https://chatgpt.com/c/fixture"><div data-exporter-ignore>Export</div><script>secret</script><style>.x{}</style><button>Copy</button><a href="java&#x09;script:alert(1)">label</a><a href="mailto:a@example.org">email</a><a href="/path">path</a>',
    );
    expect(turn.blocks).toMatchObject([
      {
        children: [
          { text: "label", href: undefined },
          { text: "email", href: "mailto:a@example.org" },
          { text: "path", href: "https://chatgpt.com/path" },
        ],
      },
    ]);
  });
  it("removes active content, external SVG references, escapes, and unsupported markup", () => {
    const svg = sanitizeSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="bad()"><script>bad</script><foreignObject>bad</foreignObject><image href="https://bad"/><style>bad</style><path id="x" fill="url(https://bad)" stroke="u\\72l(https://bad)" onclick="bad" style="fill:#f00;stroke:url(#safe)"/><use href="#x"/><use href="//bad"/><animate attributeName="href"/></svg>',
    );
    expect(svg).not.toMatch(
      /bad|foreignObject|script|onload|onclick|animate|style|image/i,
    );
    expect(svg).toContain('href="#x"');
    expect(svg).toContain('fill="#f00"');
    expect(svg).toContain('stroke="url(#safe)"');
    expect(sanitizeSvg("<svg><broken></svg>")).toBe("");
    expect(sanitizeSvg("<!DOCTYPE svg><svg/>")).toBe("");
    expect(sanitizeSvg("<html/>")).toBe("");
    const math = extract(
      '<math href="javascript:bad"><mi onclick="bad">x</mi></math>',
    );
    expect(JSON.stringify(math)).not.toContain("bad");
  });
  it("captures local images and provides an explicit placeholder for unavailable assets", () => {
    const turn = extract(
      '<p><img src="data:image/png;base64,AA==" alt="local"></p><iframe src="https://example.org"></iframe><img src="https://example.org/secret" alt="remote">',
    );
    expect(turn.blocks[0]).toMatchObject({
      type: "media",
      kind: "image",
      alt: "local",
    });
    expect(JSON.stringify(turn)).not.toContain("https://");
    expect(JSON.stringify(turn)).toContain("[remote unavailable]");
    expect(turn.warnings[0]).toContain("inaccessible");
  });
  it("restricts selection to one message, preserving partial text style and complete math", () => {
    document.body.innerHTML =
      '<div data-message-author-role="user">private</div><div data-message-author-role="assistant"><p><b>Hello</b>' +
      katex.renderToString("x^2") +
      " more</p></div>";
    const roots = messageElements(document);
    expect(messageId(roots[1], 1)).toBe("turn-1");
    const range = document.createRange();
    const selection = window.getSelection()!;
    range.setStart(document.querySelector("b")!.firstChild!, 2);
    range.setEnd(
      document.querySelector(".katex-html :is(.base,.katex-base)")!,
      1,
    );
    selection.removeAllRanges();
    selection.addRange(range);
    expect(extractSelection(selection)).toMatchObject({
      role: "assistant",
      blocks: [
        {
          children: [
            { text: "llo", bold: true },
            { type: "math", tex: "x^2" },
          ],
        },
      ],
    });
    range.setStart(roots[0].firstChild!, 0);
    expect(extractSelection(selection)).toBeUndefined();
    selection.removeAllRanges();
    expect(extractSelection(selection)).toBeUndefined();
  });
});
