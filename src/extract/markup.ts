// Parse inert XML and emit only presentation elements, plain text and safe
// attributes. Never attach source subtrees to the editor's live DOM.
const svg = "http://www.w3.org/2000/svg";
const math = "http://www.w3.org/1998/Math/MathML";
const words = (s: string) => new Set(s.split(/\s+/));
const svgNames = words(
  "svg title desc g defs symbol use path circle ellipse rect polygon polyline line text tspan textPath linearGradient radialGradient stop clipPath mask marker pattern",
);
const paint = words(
  "fill stroke opacity fill-opacity stroke-opacity stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit fill-rule clip-rule clip-path stop-color stop-opacity color marker-start marker-mid marker-end font-family font-size font-style font-weight letter-spacing text-anchor dominant-baseline alignment-baseline baseline-shift vector-effect paint-order visibility display",
);
const svgAttrs = words(
  "id xmlns viewBox width height preserveAspectRatio x y dx dy x1 x2 y1 y2 cx cy r rx ry fx fy points d transform rotate mask maskUnits maskContentUnits gradientUnits gradientTransform spreadMethod offset clipPathUnits refX refY orient markerWidth markerHeight markerUnits startOffset textLength lengthAdjust patternUnits patternContentUnits patternTransform role aria-label",
);
const mathNames = words(
  "math semantics annotation mrow mfrac msub msup msubsup msqrt mroot mi mn mo ms mtext mspace merror mtable mtr mtd mstyle mpadded mphantom mover munder munderover menclose mfenced mmultiscripts mprescripts none maligngroup malignmark mlabeledtr",
);
const mathAttrs = words(
  "display encoding mathvariant mathsize mathcolor mathbackground scriptlevel displaystyle scriptsizemultiplier scriptminsize stretchy symmetric minsize maxsize largeop movablelimits accent accentunder columnalign columnspacing rowspacing rowalign columnlines columnspan rowspan rowlines frame framespacing fence separator form lspace rspace width height depth voffset linethickness notation open close separators bevelled linebreak",
);
const fragment = /^#[a-z0-9_.:-]+$/i;
function safePaint(value: string) {
  return (
    (/^[\w #,.()%+'"-]+$/.test(value) &&
      !/url|var\s*\(|expression/i.test(value)) ||
    /^url\(\s*["']?#[\w.:-]+["']?\s*\)$/i.test(value)
  );
}

function clean(
  raw: string,
  kind: "svg" | "math",
  warn?: (message: string) => void,
) {
  if (!raw || /<!DOCTYPE|<!ENTITY/i.test(raw)) return "";
  const parsed = new DOMParser().parseFromString(raw, "application/xml");
  const root = parsed.documentElement;
  if (root.localName !== kind || parsed.querySelector("parsererror")) return "";
  const isSvg = kind === "svg";
  const ns = isSvg ? svg : math;
  const names = isSvg ? svgNames : mathNames;
  const attrs = isSvg ? svgAttrs : mathAttrs;
  const target = document.implementation.createDocument(ns, kind);
  function copy(from: Element, to: Element, depth: number) {
    if (depth > 150) throw new Error("Markup too deep");
    for (const item of from.attributes) {
      const name = item.localName,
        value = item.value.trim();
      if (name === "xmlns") continue;
      if (isSvg && name === "href" && fragment.test(value))
        to.setAttribute("href", value);
      else if (item.namespaceURI) continue;
      else if (isSvg && name === "style") {
        // Preserve simple inline presentation styles without carrying CSS
        // selectors, escapes, variables or arbitrary CSS into the export.
        for (const rule of value.split(";")) {
          const [key, v] = rule.split(":").map((x) => x.trim());
          if (paint.has(key) && v && safePaint(v)) to.setAttribute(key, v);
        }
      } else if (
        (attrs.has(name) || (isSvg && paint.has(name))) &&
        ((!paint.has(name) &&
          !["mask", "mathcolor", "mathbackground"].includes(name)) ||
          safePaint(value))
      ) {
        to.setAttribute(name, value);
      }
    }
    for (const child of from.childNodes) {
      if (
        child.nodeType === Node.TEXT_NODE ||
        child.nodeType === Node.CDATA_SECTION_NODE
      ) {
        to.append(target.createTextNode(child.textContent ?? ""));
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        if (
          !names.has(el.localName) ||
          (el.namespaceURI && el.namespaceURI !== ns)
        ) {
          if (!isSvg && el.localName !== "annotation-xml")
            throw new Error("Unsupported MathML");
          if (isSvg)
            warn?.(
              "Some SVG details were removed. Check the diagram in preview.",
            );
          continue;
        }
        const dest = target.createElementNS(ns, el.localName);
        to.append(dest);
        copy(el, dest, depth + 1);
      }
    }
  }
  try {
    copy(root, target.documentElement, 0);
    return new XMLSerializer().serializeToString(target.documentElement);
  } catch {
    return "";
  }
}

export const sanitizeSvg = (raw: string, warn?: (message: string) => void) =>
  clean(raw, "svg", warn);
export const sanitizeMath = (raw: string) => clean(raw, "math");
