// Parse inert XML and emit only presentation elements, plain text and safe
// attributes. Never attach source subtrees to the editor's live DOM.
const svg = "http://www.w3.org/2000/svg";
const math = "http://www.w3.org/1998/Math/MathML";
const words = (s: string) => new Set(s.split(/\s+/));
const svgNames = words(
  "svg title desc g defs symbol use path circle ellipse rect polygon polyline line text tspan textPath linearGradient radialGradient stop clipPath mask marker pattern",
);
export const paint = words(
  "fill stroke opacity fill-opacity stroke-opacity stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit fill-rule clip-rule clip-path stop-color stop-opacity color marker-start marker-mid marker-end font-family font-size font-style font-weight font-stretch font-variant letter-spacing word-spacing text-anchor dominant-baseline alignment-baseline baseline-shift vector-effect paint-order visibility display mask mask-type text-decoration text-rendering shape-rendering direction writing-mode color-interpolation overflow transform-origin",
);
const svgAttrs = words(
  "id xmlns viewBox width height preserveAspectRatio x y dx dy x1 x2 y1 y2 cx cy r rx ry fx fy fr points d transform rotate maskUnits maskContentUnits gradientUnits gradientTransform spreadMethod offset clipPathUnits refX refY orient markerWidth markerHeight markerUnits startOffset textLength lengthAdjust pathLength patternUnits patternContentUnits patternTransform role aria-label",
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
    (/^[\w #,.()%+'"/-]+$/.test(value) &&
      !/url|var\s*\(|expression|\/[/*]/i.test(value)) ||
    /^url\(\s*(["']?)#[\w.:-]+\1\s*\)(?:\s+(?:#[a-f0-9]+|none|[a-z]+))?$/i.test(
      value,
    )
  );
}

// Some chart libraries use HTML for category labels, while drawing the
// numeric ticks directly in SVG. Keep only visible text and measured positions.
// Raw SVG input never goes through this live-layout path.
function copyChartLabels(box: Element, root: Element, output: Element) {
  if (!(root instanceof SVGSVGElement) || !box.isConnected) return false;
  const matrix = root.getScreenCTM();
  if (!matrix || !matrix.a || !matrix.d || matrix.b || matrix.c) return false;
  const bounds = root.getBoundingClientRect();
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let copied = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    const text = node.textContent?.trim();
    if (
      !parent ||
      !text ||
      text.length > 256 ||
      parent.closest(
        "script,style,template,button,textarea,select,[hidden],.sr-only",
      ) ||
      !parent.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
      })
    )
      continue;
    range.selectNodeContents(node);
    const lines = range.getClientRects();
    if (lines.length !== 1) continue;
    const rect = lines[0];
    if (
      !rect.width ||
      !rect.height ||
      rect.bottom < bounds.top ||
      rect.top > bounds.bottom ||
      rect.left > bounds.right ||
      rect.right < bounds.left
    )
      continue;
    const style = getComputedStyle(parent);
    const label = output.ownerDocument.createElementNS(svg, "text");
    label.textContent = text;
    label.setAttribute(
      "x",
      String((rect.left + rect.width / 2 - matrix.e) / matrix.a),
    );
    label.setAttribute(
      "y",
      String((rect.top + rect.height / 2 - matrix.f) / matrix.d),
    );
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("dominant-baseline", "central");
    label.setAttribute(
      "font-size",
      String(parseFloat(style.fontSize) / Math.abs(matrix.d)),
    );
    label.setAttribute("font-weight", style.fontWeight);
    label.setAttribute("font-family", "Arial, sans-serif");
    if (safePaint(style.color)) label.setAttribute("fill", style.color);
    label.setAttribute("stroke", "none");
    output.append(label);
    copied = true;
  }
  return copied;
}

type PaintMap = (node: Element) => Map<string, string>;
function clean(
  raw: string | Element,
  kind: "svg" | "math",
  warn?: (message: string) => void,
  computed?: PaintMap,
) {
  if (!raw || (typeof raw === "string" && /<!DOCTYPE|<!ENTITY/i.test(raw)))
    return "";
  const root =
    typeof raw === "string"
      ? new DOMParser().parseFromString(raw, "application/xml").documentElement
      : raw;
  if (root.localName !== kind || root.querySelector("parsererror")) return "";
  const isSvg = kind === "svg";
  const ns = isSvg ? svg : math;
  if (root.namespaceURI && root.namespaceURI !== ns) return "";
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
      else if (
        (attrs.has(name) || (isSvg && paint.has(name))) &&
        ((!paint.has(name) &&
          !["mask", "mathcolor", "mathbackground"].includes(name)) ||
          safePaint(value))
      ) {
        to.setAttribute(name, value);
      }
    }
    if (isSvg) {
      // Inline declarations outrank XML attributes regardless of source order.
      // Never copy selectors, active CSS, custom properties or external URLs.
      const applied = new Map<string, string>();
      for (const rule of (from.getAttribute("style") || "").split(";")) {
        const colon = rule.indexOf(":");
        if (colon < 1) continue;
        const key = rule.slice(0, colon).trim().toLowerCase();
        const value = rule
          .slice(colon + 1)
          .replace(/!important\s*$/i, "")
          .trim();
        if (key === "marker")
          for (const pos of ["start", "mid", "end"])
            applied.set("marker-" + pos, value);
        else applied.set(key, value);
      }
      if (computed)
        for (const [key, value] of computed(from)) applied.set(key, value);
      for (const [key, value] of applied) {
        if (paint.has(key) && safePaint(value)) to.setAttribute(key, value);
        if (key === "transform" && /^matrix\([-+e0-9.,\s]+\)$/i.test(value))
          to.setAttribute(key, value);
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
        // Styles on live diagrams are already resolved. Keep linked drawings
        // by unwrapping the anchor, never its navigation behavior.
        if (isSvg && computed && el.localName === "style") continue;
        if (
          isSvg &&
          computed &&
          el.localName === "foreignObject" &&
          copyChartLabels(el, root, target.documentElement)
        )
          continue;
        if (
          isSvg &&
          el.localName === "a" &&
          (!el.namespaceURI || el.namespaceURI === svg)
        ) {
          const group = target.createElementNS(svg, "g");
          to.append(group);
          copy(el, group, depth + 1);
          group.removeAttribute("href");
          continue;
        }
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
export const captureSvg = (
  root: Element,
  warn: (message: string) => void,
  computed?: PaintMap,
) => clean(root, "svg", warn, computed);
export const sanitizeMath = (raw: string) => clean(raw, "math");
