import { readFileSync } from "node:fs";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { extractDocument } from "../src/extract";
import { defaultFormat, selectTurns } from "../src/presets";
import { Preview } from "../src/preview";

const fixture = readFileSync("tests/fixtures/science.html", "utf8");
const parse = (html: string) =>
  extractDocument(new DOMParser().parseFromString(html, "text/html"));
const response = (body: string) =>
  parse('<div data-message-author-role="assistant">' + body + "</div>");
let mount: HTMLDivElement;
let root: Root;

// jsdom has no font loading or page layout. The browser suite covers those.
const needsFonts = !document.fonts;
beforeAll(() => {
  if (needsFonts)
    Object.defineProperty(document, "fonts", {
      value: { ready: Promise.resolve() },
      configurable: true,
    });
});
afterAll(() => {
  if (needsFonts) Reflect.deleteProperty(document, "fonts");
});
beforeEach(() => {
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
});
afterEach(() => {
  root.unmount();
  mount.remove();
});
function render(doc = parse(fixture), format = defaultFormat()) {
  flushSync(() => root.render(<Preview doc={doc} format={format} />));
  return mount.querySelector<HTMLElement>(".paper")!;
}

describe("print preview DOM", () => {
  it("renders order, nested lists, source links, merged cells and literal code from extracted turns", () => {
    const paper = render();
    expect(paper.querySelector("h1")?.textContent).toBe("Laboratory notebook");
    expect(paper.querySelectorAll(":scope > section")).toHaveLength(4);
    expect(paper.querySelectorAll("p.prompt")).toHaveLength(2);
    expect(paper.querySelector("ol")?.start).toBe(2);
    expect(
      [...paper.querySelectorAll("ol > li > ul > li")].map(
        (li) => li.textContent,
      ),
    ).toEqual(["Check units", "Check the boundary"]);
    const citation = paper.querySelector<HTMLAnchorElement>(
      "blockquote a:last-of-type",
    )!;
    expect(citation.href).toBe("https://example.org/paper");
    expect(citation.rel).toContain("noopener");
    expect(citation.rel).toContain("noreferrer");
    expect(paper.querySelector("pre")?.textContent).toBe(
      "def flux(D, grad):\n    return -D * grad",
    );
    const table = paper.querySelector("table")!;
    expect(table.rows[0].cells[0].rowSpan).toBe(2);
    expect(table.rows[0].cells[1].colSpan).toBe(2);
    expect(
      table.rows[2].cells[2].querySelector("annotation")?.textContent,
    ).toBe("V_0");
  });

  it("typesets calculus, matrices, cases, vector notation and reactions exactly once per equation", () => {
    const paper = render();
    const math = [...paper.querySelectorAll(".formula math")];
    expect(math).toHaveLength(9);
    expect(paper.querySelectorAll(".equation")).toHaveLength(6);
    expect(paper.querySelectorAll(".formula .katex-html")).toHaveLength(9);
    expect(paper.textContent).not.toContain("duplicate");
    for (const item of math) {
      const tex = item.closest(".formula")!.getAttribute("title");
      expect(tex).toBeTruthy();
      expect(item.querySelector("annotation")?.textContent).toBe(tex);
    }
    expect(math[0].querySelector("msup")?.textContent).toBe("x2");
    expect(math[1].querySelector("mfrac msqrt")?.textContent).toContain("1+");
    expect(math[2].textContent).toContain("∑");
    expect(math[3].querySelectorAll("mfrac")).toHaveLength(2);
    const matrices = math[4].querySelectorAll("mtable");
    expect(matrices).toHaveLength(2);
    for (const matrix of matrices)
      expect(
        [...matrix.querySelectorAll("mtd")].map((c) => c.textContent),
      ).toEqual(["1", "2", "3", "4"]);
    expect(math[5].querySelectorAll("mtable mtr")).toHaveLength(2);
    expect(
      math[5].querySelector("mtr:last-child mtd:last-child")?.textContent,
    ).toBe("x<0");
    expect(math[6].querySelectorAll("mover")).toHaveLength(2);
    expect(math[7].querySelectorAll("msub")).toHaveLength(3);
    expect(math[7].querySelector("mover mo")?.textContent).toBe("→");
    expect(paper.textContent).toContain("ΔE ≈ 2 μJ");
  });

  it("leaves the original SVG as paths inside a local image, with a separate caption", () => {
    const paper = render();
    const img = paper.querySelector<HTMLImageElement>(".illustration img")!;
    expect(img.alt).toBe("Step response");
    expect(img.width).toBe(400);
    expect(img.src).toMatch(/^data:image\/svg\+xml/);
    const svg = new DOMParser().parseFromString(
      decodeURIComponent(img.src.slice(img.src.indexOf(",") + 1)),
      "image/svg+xml",
    );
    expect(svg.querySelectorAll("path")).toHaveLength(2);
    expect(svg.querySelector("path:nth-of-type(2)")?.getAttribute("d")).toBe(
      "M20 120Q60 10 185 20L380 20",
    );
    expect(svg.querySelector("text")?.textContent).toBe("V(t)");
    expect(img.parentElement?.nextElementSibling?.textContent).toBe(
      "Figure 1. Step response",
    );
  });

  it("applies custom page layout, independent styles and subsequent selection changes without stale formulas", () => {
    const doc = parse(fixture);
    const format = defaultFormat();
    format.page = { size: "Legal", landscape: true, margin: 12 };
    Object.assign(format.styles.h2, {
      font: "Georgia",
      size: 21,
      align: "right",
      weight: 400,
      before: 12,
      after: 8,
      line: 1.8,
    });
    format.styles.inlineMath.size = 13;
    format.styles.displayMath.size = 17;
    format.styles.prompt.size = 18;
    format.styles.citation.size = 8;
    format.styles.table.size = 10;
    const paper = render(doc, format);
    expect(mount.querySelector("style")?.textContent).toMatch(
      /Legal landscape;\s*margin:\s*12mm/,
    );
    expect(paper.style.getPropertyValue("--sheet")).toBe("355.6mm");
    const heading = paper.querySelector("h2")!.style;
    expect(heading.fontFamily).toContain("Georgia");
    expect(heading).toMatchObject({
      fontSize: "21pt",
      textAlign: "right",
      fontWeight: "400",
      marginTop: "12pt",
      marginBottom: "8pt",
      lineHeight: "1.8",
    });
    const size = (selector: string) =>
      paper.querySelector<HTMLElement>(selector)!.style.fontSize;
    expect(size("p.prompt")).toBe("18pt");
    expect(size("p .formula")).toBe("13pt");
    expect(size(".equation .formula")).toBe("17pt");
    expect(size('a[href="https://example.org/paper"] span')).toBe("8pt");
    expect(size("td p")).toBe("10pt");
    const selected = render({ ...doc, turns: selectTurns(doc, ["a2"], false) });
    expect(selected.querySelectorAll("section")).toHaveLength(1);
    expect(selected.querySelector("p.prompt")).toBeNull();
    expect(selected.querySelectorAll(".formula math")).toHaveLength(5);
    expect(selected.textContent).not.toMatch(/Derive|Diffusion|Compare models/);
    expect(selected.querySelector("h2")!.style.fontSize).not.toBe("21pt");
  });

  it("renders unavailable TeX as literal source and avoids active markup, remote media or links", () => {
    const doc =
      response(String.raw`<p><a href="javascript:bad()">visible label</a> \(\href{https://example.org}{x}\) \(\bad{y}\)</p>
      <svg xmlns="http://www.w3.org/2000/svg" onload="bad()"><script>bad()</script><image href="https://example.org/private"/><path d="M0 0H2"/></svg>
      <img alt="external" src="https://example.org/private"><iframe src="https://example.org/private"></iframe>`);
    doc.title = '<img src="https://example.org/title">';
    const paper = render(doc);
    expect(paper.querySelector("h1")?.textContent).toBe(doc.title);
    expect(
      paper.querySelector(
        "script,iframe,a,img[src^='http'],[onload],.katex-error",
      ),
    ).toBeNull();
    expect(paper.textContent).toContain("visible label");
    expect(paper.textContent).toContain("\\href{https://example.org}{x}");
    expect(paper.textContent).toContain("\\bad{y}");
    expect(paper.textContent).toContain("[external unavailable]");
    expect(decodeURIComponent(paper.querySelector("img")!.src)).not.toMatch(
      /bad|script|private/,
    );
  });

  it("uses sanitized native presentation MathML when TeX is missing or contains a refused command", () => {
    const doc =
      response(String.raw`<p><math href="javascript:bad()"><msqrt><mi onclick="bad()">x</mi></msqrt></math>
      <math><semantics><mi>y</mi><annotation encoding="application/x-tex">\href{https://example.org}{y}</annotation></semantics></math></p>`);
    const paper = render(doc);
    expect(paper.querySelector("math msqrt mi")?.textContent).toBe("x");
    expect(paper.querySelector("a,[href],[onclick]")).toBeNull();
    expect(
      paper.querySelectorAll("math")[1].querySelector("mi")?.textContent,
    ).toBe("y");
  });
});
