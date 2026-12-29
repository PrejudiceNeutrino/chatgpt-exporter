import { afterEach, describe, expect, it } from "vitest";
import { sanitizeSvg } from "../src/extract/markup";
import { media } from "../src/extract/media";
import { diagram } from "../src/diagram";
import type { Media } from "../src/model";

const wrap = (body: string, attrs = "") =>
  '<svg xmlns="http://www.w3.org/2000/svg" ' + attrs + ">" + body + "</svg>";
const parse = (data: string) =>
  new DOMParser().parseFromString(data, "image/svg+xml").documentElement;
const chart = (body: string, attrs = ""): Media => ({
  type: "media",
  kind: "svg",
  data: wrap(body, attrs),
  alt: "Signal",
  width: 320,
  height: 160,
  background: "#151515",
});
const read = (node: Media, mode: Parameters<typeof diagram>[1] = "print") =>
  parse(diagram(node, mode).data);
function fromPage(markup: string) {
  document.body.innerHTML = markup;
  const node = media(document.querySelector("svg")!, () => {});
  expect(node?.kind).toBe("svg");
  return node!;
}
afterEach(() => document.body.replaceChildren());

describe("vector capture", () => {
  it("resolves class-only styling on the outermost SVG", () => {
    const node = fromPage(
      '<style>.chart{stroke:#5487ae;stroke-width:3px;fill:none}</style><svg class="chart"><path d="M1 2H3"/></svg>',
    );
    const root = parse(node.data);
    expect(root.getAttribute("stroke")).toMatch(/#5487ae|rgb\(84, 135, 174\)/);
    expect(root.getAttribute("stroke-width")).toBe("3px");
    expect(root.getAttribute("fill")).toBe("none");
    expect(root.hasAttribute("class")).toBe(false);
  });
  it("preserves inherited color and background without descendant classes", () => {
    const node = fromPage(
      '<div style="color:#ddd;background:#151515"><svg><text fill="currentColor">Axis</text></svg></div>',
    );
    expect(node.background).toBe("rgb(21, 21, 21)");
    expect(parse(node.data).getAttribute("color")).toBe("rgb(221, 221, 221)");
  });
  it("applies local CSS for strokes, joins and opacity without embedding style rules", () => {
    // jsdom computes HTML style rules but does not attach SVGStyleElement sheets.
    const node = fromPage(
      '<style>.curve{stroke-linejoin:round;stroke-dasharray:2 4;opacity:0.45;stroke-linecap:square}</style><svg><style>.other{fill:#ddd}</style><path class="curve"/></svg>',
    );
    const svg = parse(node.data);
    const path = svg.querySelector("path")!;
    expect(svg.querySelector("style")).toBeNull();
    expect(path.getAttribute("opacity")).toBe("0.45");
    expect(path.getAttribute("stroke-linejoin")).toBe("round");
    expect(path.getAttribute("stroke-linecap")).toBe("square");
    expect(path.getAttribute("stroke-dasharray")).toContain("2");
  });
  it("prioritizes inline presentation declarations regardless of attribute order", () => {
    const data = sanitizeSvg(
      wrap(
        '<path style="stroke:#a12 !important;fill:#b23" stroke="#fff" fill="none"/>',
      ),
    );
    expect(data).toContain('stroke="#a12"');
    expect(data).toContain('fill="#b23"');
  });
  it("retains viewBox dimensions and title for unmounted fragments", () => {
    const source = new DOMParser().parseFromString(
      wrap("<title>Impulse</title>", 'viewBox="-10 -20 300 160"'),
      "text/html",
    );
    const node = media(source.querySelector("svg")!, () => {});
    expect(node).toMatchObject({ width: 300, height: 160, alt: "Impulse" });
  });
  it("retains vector geometry, markers, clipping and opacity", () => {
    const data = sanitizeSvg(
      wrap(
        '<defs><marker id="head" refX="4" orient="auto" markerWidth="4"><polygon points="0,0 4,3 0,6"/></marker><clipPath id="axes"><rect width="40" height="20"/></clipPath></defs><g clip-path="url(#axes)" opacity=".6"><path d="M3,5H65" stroke-opacity=".75" marker-end="url(#head)" vector-effect="non-scaling-stroke"/></g>',
      ),
    );
    for (const term of [
      'orient="auto"',
      "url(#axes)",
      "url(#head)",
      'stroke-opacity=".75"',
      'opacity=".6"',
      "non-scaling-stroke",
      'points="0,0 4,3 0,6"',
    ])
      expect(data).toContain(term);
  });
  it("keeps local gradient chains, stops, transforms and fallback colors", () => {
    const data = sanitizeSvg(
      wrap(
        '<linearGradient id="r" gradientTransform="rotate(45)"><stop offset="30%" stop-color="red" stop-opacity=".8"/></linearGradient><radialGradient href="#r" id="g" fr="3%"/><circle fill="url(#g) red"/>',
      ),
    );
    for (const term of [
      'href="#r"',
      "rotate(45)",
      'stop-color="red"',
      'stop-opacity=".8"',
      'fr="3%"',
      "url(#g) red",
    ])
      expect(data).toContain(term);
  });
  it("normalizes same-document paint references without retaining source URLs", () => {
    const node = fromPage(
      '<style>.track{fill:url("' +
        document.URL +
        '#g")}</style><svg><defs><pattern id="g"/></defs><path class="track"/></svg>',
    );
    expect(node.data).toContain('fill="url(#g)"');
    expect(node.data).not.toContain(document.URL);
  });
  it("retains quoted local fragments containing colons in style declarations", () => {
    const data = sanitizeSvg(
      wrap('<path style="fill:url(&quot;#id:7&quot;);marker:url(#m)"/>'),
    );
    expect(data).toContain("#id:7");
    for (const end of ["start", "mid", "end"])
      expect(data).toContain("marker-" + end + '="url(#m)"');
  });
  it("supports internal symbol reuse and preserves text on curves", () => {
    const data = sanitizeSvg(
      wrap(
        '<defs><path id="arc" d="M0,20Q15,0 30,20"/></defs><use xlink:href="#arc"/><text><textPath xlink:href="#arc" startOffset="30%">μs</textPath></text>',
        'xmlns:xlink="http://www.w3.org/1999/xlink"',
      ),
    );
    expect(data.match(/href="#arc"/g)).toHaveLength(2);
    expect(data).toContain('startOffset="30%"');
    expect(data).toContain("μs");
  });
  it("preserves labels and geometry inside links without navigation", () => {
    const data = sanitizeSvg(
      wrap(
        '<a href="https://external.invalid"><text>Figure</text><circle r="2"/></a>',
      ),
    );
    expect(data).not.toMatch(/href|external/);
    expect(data).toContain("Figure");
    expect(data).toContain('r="2"');
  });
  it("decodes embedded SVG without flattening it to a bitmap", () => {
    const image = document.createElement("img");
    image.src =
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(wrap("<text>Ω</text>"));
    const node = media(image, () => {});
    expect(node?.kind).toBe("svg");
    expect(node?.data).toContain("Ω");
  });
});
describe("inert SVG", () => {
  it.each([
    ["foreign HTML", "<foreignObject><p>attack</p></foreignObject>"],
    ["external stylesheets", '<style>@import "https://attack";</style>'],
    ["events", '<rect onfocus="attack()" onload="attack()"/>'],
    [
      "external paint",
      '<path fill="url(https://attack/a)" style="stroke:url(//attack/b)"/>',
    ],
    ["external reference", '<use href="external.svg#attack"/>'],
    ["embedded scripts", '<script>alert("attack")</script>'],
    ["animated URLs", '<animate attributeName="href" to="attack"/>'],
    ["CSS escape", '<path stroke="u\\72l(https://attack/a)"/>'],
    [
      "remote masks",
      '<g mask="url(//attack)" clip-path="url(data:image/attack)"/>',
    ],
    ["nested image", '<image href="https://attack/asset"/>'],
    ["unsupported namespaces", '<path xmlns="urn:attack" id="attack"/>'],
  ])("rejects %s", (_, body) => {
    const data = sanitizeSvg(wrap(body + "<text>Safe</text>"));
    expect(data).toContain("Safe");
    expect(data).not.toContain("attack");
  });
  it("refuses entities, malformed XML and foreign roots", () => {
    for (const raw of [
      '<!DOCTYPE svg [<!ENTITY ext "bad">]><svg>&ext;</svg>',
      "<svg>",
      "<svg xmlns='urn:bad'/>",
    ])
      expect(sanitizeSvg(raw)).toBe("");
  });
  it("does not import styles or unsafe content through print conversion", () => {
    const node = chart('<script>attack()</script><use href="https://attack"/>');
    for (const mode of ["original", "print", "grayscale"] as const)
      expect(diagram(node, mode).data).not.toContain("attack");
  });
});
describe("paper transformations", () => {
  it("restores the original sampled background at nonzero viewBox coordinates", () => {
    const node = chart(
      '<path d="M1 2L3 4" stroke="red"/>',
      'viewBox="-10 5 90 45"',
    );
    const rect = read(node, "original").firstElementChild!;
    expect(rect.localName).toBe("rect");
    expect(
      ["x", "y", "width", "height", "fill"].map((k) => rect.getAttribute(k)),
    ).toEqual(["-10", "5", "90", "45", "rgb(21, 21, 21)"]);
    expect(read(node).querySelector("rect")).toBeNull();
    expect(node.data).not.toContain("<rect");
  });
  it("leaves transparent source diagrams transparent", () => {
    expect(
      read(
        { ...chart("<text>Hello</text>"), background: undefined },
        "original",
      ).querySelector("rect"),
    ).toBeNull();
  });
  it("darkens light labels and neutral axes without changing data colors", () => {
    const root = read(
      chart(
        '<g fill="#eee"><text>units</text><path stroke="#ccc"/><circle fill="#6ff"/><path stroke="#f44"/></g>',
      ),
    );
    expect(root.querySelector("text")?.getAttribute("fill")).toBe(
      "rgb(86, 86, 86)",
    );
    expect(root.querySelector("path")?.getAttribute("stroke")).toBe(
      "rgb(80, 80, 80)",
    );
    expect(root.querySelector("circle")?.getAttribute("fill")).toBe("#6ff");
    expect(root.querySelector("path:last-child")?.getAttribute("stroke")).toBe(
      "#f44",
    );
  });
  it.each([
    '<rect width="60" height="20" fill="#000"/>',
    '<circle cx="20" cy="10" r="9" fill="#113355"/>',
    '<ellipse cx="20" cy="10" rx="16" ry="7" fill="black"/>',
  ])("preserves inverse text over filled nodes %s", (shape) => {
    const root = read(
      chart(
        shape +
          '<text x="20" y="10" fill="#fff">Legend</text><text x="100" y="10" fill="#fff">Axis</text>',
      ),
    );
    const [legend, axis] = root.querySelectorAll("text");
    expect(legend.getAttribute("fill")).toBe("#fff");
    expect(axis.getAttribute("fill")).toBe("rgb(86, 86, 86)");
  });
  it("does not treat an invisible or transparent rectangle as a dark panel", () => {
    const root = read(
      chart(
        '<rect width="100%" height="100%" fill="#000" opacity="0"/><text fill="white">A</text>',
      ),
    );
    expect(root.querySelector("text")?.getAttribute("fill")).toBe(
      "rgb(86, 86, 86)",
    );
  });
  it("supports currentColor without changing original SVG metadata", () => {
    const node = chart(
      '<g color="#ddd"><text fill="currentColor">ms</text></g>',
    );
    const adapted = diagram(node, "print");
    expect(adapted).toMatchObject({ alt: "Signal", width: 320, height: 160 });
    expect(
      parse(adapted.data).querySelector("text")?.getAttribute("fill"),
    ).toBe("rgb(86, 86, 86)");
    expect(node.data).toContain("currentColor");
  });
  it("converts chromatic fills, strokes, and translucent gradient stops to gray", () => {
    const root = read(
      chart(
        '<defs><linearGradient id="g"><stop stop-color="rgba(0, 255, 0, 0.5)"/></linearGradient></defs><path fill="url(#g)" stroke="red"/><circle fill="#00f"/>',
      ),
      "grayscale",
    );
    expect(root.querySelector("path")?.getAttribute("fill")).toBe("url(#g)");
    expect(root.querySelector("path")?.getAttribute("stroke")).toBe(
      "rgb(54, 54, 54)",
    );
    expect(root.querySelector("circle")?.getAttribute("fill")).toBe(
      "rgb(18, 18, 18)",
    );
    expect(root.querySelector("stop")?.getAttribute("stop-color")).toBe(
      "rgba(182, 182, 182, 0.5)",
    );
  });
  it("leaves alpha masks and clip path contents untouched", () => {
    const root = read(
      chart(
        '<mask id="m"><rect fill="#f0a"/></mask><clipPath id="c"><circle fill="lime"/></clipPath>',
      ),
      "grayscale",
    );
    expect(root.querySelector("rect")?.getAttribute("fill")).toBe("#f0a");
    expect(root.querySelector("circle")?.getAttribute("fill")).toBe("lime");
  });
  it("keeps bitmap content and alt text untouched in all modes", () => {
    const node: Media = {
      type: "media",
      kind: "image",
      alt: "photo",
      data: "data:image/png;base64,AA==",
    };
    for (const mode of ["original", "print", "grayscale"] as const)
      expect(diagram(node, mode)).toBe(node);
  });
});
