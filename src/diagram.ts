import { sanitizeSvg } from "./extract/markup";
import type { Media } from "./model";

type Mode = "original" | "print" | "grayscale";
type RGBA = [number, number, number, number];
const ns = "http://www.w3.org/2000/svg";
const cache = new WeakMap<Media, Partial<Record<Mode, Media>>>();

// Source styles are usually computed rgb(). Resolve static named or modern
// CSS colors without inserting any markup or loading a remote resource.
function parse(value: string): RGBA | undefined {
  const hex = /^#([a-f0-9]{3,4}|[a-f0-9]{6}|[a-f0-9]{8})$/i.exec(value);
  if (hex) {
    const digits =
      hex[1].length <= 4 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    const byte = (i: number) => parseInt(digits.slice(i, i + 2), 16);
    return [byte(0), byte(2), byte(4), digits.length === 8 ? byte(6) / 255 : 1];
  }
  const rgb = /^rgba?\(([\d.,% /]+)\)$/i.exec(value);
  if (rgb) {
    const channels = rgb[1].trim().split(/[\s,/]+/);
    const [r, g, b, a = 1] = channels.map((part, i) =>
      part.endsWith("%")
        ? (parseFloat(part) / 100) * (i === 3 ? 1 : 255)
        : Number(part),
    );
    if (Number.isFinite(r + g + b + a)) return [r, g, b, a];
  }
}
function palette() {
  const seen = new Map<string, RGBA | undefined>();
  const span = document.createElement("span");
  let ctx: CanvasRenderingContext2D | null | undefined;
  return (value: string) => {
    if (seen.has(value)) return seen.get(value);
    let color = parse(value);
    if (
      !color &&
      !/^(?:none|inherit|currentcolor|url|context-|transparent)/i.test(value)
    ) {
      span.style.color = "";
      span.style.color = value;
      if (span.style.color) {
        color = parse(getComputedStyle(span).color);
        if (!color && typeof CanvasRenderingContext2D !== "undefined") {
          // Chromium can retain wide-gamut CSS notation. Convert a single
          // solid color sample to sRGB, never rasterize the diagram.
          ctx ??= document
            .createElement("canvas")
            .getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.clearRect(0, 0, 1, 1);
            ctx.fillStyle = span.style.color;
            ctx.fillRect(0, 0, 1, 1);
            const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
            color = [r, g, b, a / 255];
          }
        }
      }
    }
    seen.set(value, color);
    return color;
  };
}

// Keep emphasis from dark themes readable on white paper.
export function paperInk() {
  const resolve = palette();
  return (value: string) => {
    const rgba = resolve(value);
    if (!rgba || !rgba[3]) return;
    const channels = rgba.slice(0, 3);
    const neutral = Math.max(...channels) - Math.min(...channels) < 14;
    if (neutral && luma(rgba) > 220 && rgba[3] > 0.9) return;
    const scale = Math.min(1, (neutral ? 102 : 110) / luma(rgba));
    return (
      "#" +
      channels
        .map((v) =>
          Math.round(v * scale)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  };
}

function luma([r, g, b]: RGBA) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function draw([r, g, b, a]: RGBA, gray: boolean) {
  const mono = Math.round(luma([r, g, b, a]));
  const rgb = gray ? [mono, mono, mono] : [r, g, b].map(Math.round);
  return a < 1
    ? "rgba(" + rgb.join(", ") + ", " + a + ")"
    : "rgb(" + rgb.join(", ") + ")";
}
function inherited(el: Element, name: string): string {
  const found = el.closest("[" + name + "]")?.getAttribute(name) || "";
  return name !== "color" && /^currentcolor$/i.test(found)
    ? inherited(el, "color")
    : found;
}
function number(el: Element, name: string, fallback = 0) {
  const raw = el.getAttribute(name);
  return raw === null ? fallback : Number(raw.replace(/px$/, ""));
}
function contains(shape: Element, x: number, y: number) {
  if (shape.hasAttribute("transform")) return false;
  if (shape.localName === "rect") {
    const left = number(shape, "x"),
      top = number(shape, "y");
    return (
      x >= left &&
      y >= top &&
      (shape.getAttribute("width") === "100%" ||
        x <= left + number(shape, "width")) &&
      (shape.getAttribute("height") === "100%" ||
        y <= top + number(shape, "height"))
    );
  }
  if (shape.localName === "circle" || shape.localName === "ellipse") {
    const r = number(shape, "r");
    return (
      ((x - number(shape, "cx")) / number(shape, "rx", r)) ** 2 +
        ((y - number(shape, "cy")) / number(shape, "ry", r)) ** 2 <=
      1
    );
  }
  return false;
}
// Preserve inverse text over intentional filled nodes. Bounds are reliable
// for rectangles and ellipses sharing an untransformed coordinate space.
function darkPanel(el: Element, color: ReturnType<typeof palette>) {
  const label = el.closest("text");
  if (!label) return false;
  const x = number(label, "x"),
    y = number(label, "y");
  for (
    let group: Element | null = label;
    group && !group.hasAttribute("transform");
    group = group.parentElement
  ) {
    for (
      let node = group.previousElementSibling;
      node;
      node = node.previousElementSibling
    ) {
      if (!contains(node, x, y) || node.getAttribute("display") === "none")
        continue;
      const fill = color(inherited(node, "fill") || "black");
      if (!fill) continue;
      const alpha =
        fill[3] * number(node, "opacity", 1) * number(node, "fill-opacity", 1);
      if (alpha > 0.3) return (255 - luma(fill)) * alpha > 112;
    }
  }
  return false;
}
function paper(root: Element, gray: boolean) {
  const color = palette();
  const viewBox = root
    .getAttribute("viewBox")
    ?.trim()
    .split(/[ ,]+/)
    .map(Number);
  const height = viewBox?.[3] || number(root, "height");
  const nodes = [root, ...root.querySelectorAll("*")];
  for (const node of nodes) {
    // Changing alpha mask colors can change geometry, even with opacity intact.
    if (node.closest("mask,clipPath")) continue;
    const label = ["text", "tspan", "textPath"].includes(node.localName);
    for (const key of ["fill", "stroke", "color", "stop-color"]) {
      const text = label && key === "fill";
      const paint = text ? inherited(node, key) : node.getAttribute(key);
      if (!paint) continue;
      const rgba = color(paint);
      if (!rgba || !rgba[3]) continue;
      const light = luma(rgba);
      // Keep scientific fill colors and gradient stops intact. Adapt only
      // low-contrast annotations and bright neutral axes to light paper.
      const bottomTick =
        text &&
        height > 0 &&
        number(node, "y") >= (viewBox?.[1] || 0) + height * 0.91;
      if (text && light > 145 && (bottomTick || !darkPanel(node, color))) {
        const scale = 86 / light;
        if (bottomTick) node.setAttribute("fill-opacity", "1");
        node.setAttribute(
          key,
          draw(
            [
              rgba[0] * scale,
              rgba[1] * scale,
              rgba[2] * scale,
              bottomTick ? 1 : rgba[3],
            ],
            gray,
          ),
        );
        // A fine halo keeps the new dark ink visible over irregular shapes.
        const stroke = inherited(node, "stroke");
        if (!stroke || stroke === "none") {
          node.setAttribute("stroke", "#fff");
          node.setAttribute("stroke-width", "0.15em");
          node.setAttribute("paint-order", "stroke fill");
        }
      } else if (
        key === "stroke" &&
        !label &&
        light > 175 &&
        Math.max(...rgba.slice(0, 3)) - Math.min(...rgba.slice(0, 3)) < 40
      ) {
        node.setAttribute(key, draw([80, 80, 80, rgba[3]], gray));
      } else if (gray) node.setAttribute(key, draw(rgba, true));
    }
  }
}

export function diagram(node: Media, mode: Mode): Media {
  if (node.kind !== "svg") return node;
  const variants = cache.get(node) || {};
  const hit = variants[mode];
  if (hit) return hit;
  const safe = sanitizeSvg(node.data);
  if (!safe) return { ...node, data: "" };
  const root = new DOMParser().parseFromString(
    safe,
    "image/svg+xml",
  ).documentElement;
  if (mode === "original") {
    const bg = node.background && palette()(node.background);
    if (bg && bg[3]) {
      const [x = 0, y = 0, w, h] =
        root
          .getAttribute("viewBox")
          ?.trim()
          .split(/[\s,]+/)
          .map(Number) ?? [];
      const rect = root.ownerDocument.createElementNS(ns, "rect");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", w ? String(w) : "100%");
      rect.setAttribute("height", h ? String(h) : "100%");
      rect.setAttribute("fill", draw(bg, false));
      rect.setAttribute("stroke", "none");
      rect.setAttribute("fill-opacity", "1");
      root.prepend(rect);
    }
  } else paper(root, mode === "grayscale");
  const result = { ...node, data: new XMLSerializer().serializeToString(root) };
  variants[mode] = result;
  cache.set(node, variants);
  return result;
}
