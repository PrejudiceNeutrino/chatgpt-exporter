import type { Media } from "../model";
import { captureSvg, paint, sanitizeSvg } from "./markup";

const maxPixels = 16_000_000;
const maxBytes = 8_000_000;
const raster = /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i;
const svgData = /^data:image\/svg\+xml(?:;charset=[\w-]+)?(;base64)?,(.*)$/is;
type Warn = (message: string) => void;

function size(el: Element) {
  const { width, height } = el.getBoundingClientRect();
  const dims = el
    .getAttribute("viewBox")
    ?.trim()
    .split(/[,\s]+/)
    .map(Number);
  return {
    width: width || Number(el.getAttribute("width")) || dims?.[2] || undefined,
    height:
      height || Number(el.getAttribute("height")) || dims?.[3] || undefined,
  };
}

function backdrop(el: Element) {
  const view = el.ownerDocument.defaultView;
  if (!view) return;
  for (let parent: Element | null = el; parent; parent = parent.parentElement) {
    const value = view.getComputedStyle(parent).backgroundColor;
    if (value && !/^(?:transparent|rgba\([^)]*,\s*0\))$/i.test(value))
      return value;
  }
}

// Blink can report fully qualified URLs for same-document paint servers.
// Convert them to fragments so neither a page URL nor a request escapes.
function local(value: string, url: string) {
  if (!value.includes("url(")) return value;
  const match = /^url\((["']?)([^)"']+)\1\)(.*)$/.exec(value);
  if (!match) return "";
  const [path, id] = match[2].split("#");
  if (!id || (path && path !== url.split("#")[0])) return "";
  return "url(#" + id + ")" + match[3];
}

const defaults: Record<string, string> = {
  opacity: "1",
  display: "inline",
  "clip-path": "none",
  mask: "none",
  "vector-effect": "none",
  "alignment-baseline": "auto",
  "baseline-shift": "0px",
  overflow: "visible",
  "transform-origin": "0px 0px",
  "stop-opacity": "1",
  "stop-color": "rgb(0, 0, 0)",
  "mask-type": "luminance",
};
function vector(el: Element, warn: Warn) {
  const view = el.ownerDocument.defaultView;
  if (!view || !el.isConnected) return captureSvg(el, warn);
  // Record inherited values at the root and only their changes below it.
  // Flattening every property on every <defs> child breaks <use> inheritance.
  const computed = new WeakMap<Element, CSSStyleDeclaration>();
  return captureSvg(el, warn, (node) => {
    const css = view.getComputedStyle(node);
    computed.set(node, css);
    const parent = node.parentElement && computed.get(node.parentElement);
    const out = new Map<string, string>();
    for (const key of paint) {
      let value = css
        .getPropertyValue(key === "mask" ? "mask-image" : key)
        .trim();
      if (!value || value === "initial" || value === "inherit") continue;
      if (value === "currentcolor") value = css.color;
      const baseline = defaults[key] ?? parent?.getPropertyValue(key);
      if (
        value === baseline &&
        !node.hasAttribute(key) &&
        !node.hasAttribute("style")
      )
        continue;
      value = local(value, node.ownerDocument.URL);
      if (value) out.set(key, value);
    }
    if (node !== el && css.transform?.startsWith("matrix("))
      out.set("transform", css.transform);
    return out;
  });
}

export function media(el: Element, warn: Warn): Media | undefined {
  const alt =
    el.getAttribute("alt") ||
    el.getAttribute("aria-label") ||
    el.querySelector("title")?.textContent ||
    (el.localName === "img" ? "Image" : "Diagram");
  const dims = size(el);
  let data = "";
  let kind: Media["kind"] = "image";
  try {
    if (el.localName === "svg") {
      kind = "svg";
      data = vector(el, warn);
    } else if (el.localName === "canvas") {
      const canvas = el as HTMLCanvasElement;
      if (canvas.width * canvas.height <= maxPixels) {
        // Canvas charts can draw white tick labels on transparent pixels.
        // Composite a copy on the same surface the user saw in chat.
        const bg = backdrop(el);
        const copy = el.ownerDocument.createElement("canvas");
        copy.width = canvas.width;
        copy.height = canvas.height;
        const ctx = bg && copy.getContext("2d");
        if (ctx) {
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, copy.width, copy.height);
          ctx.drawImage(canvas, 0, 0);
          data = copy.toDataURL("image/png");
        } else data = canvas.toDataURL("image/png");
      }
      warn(
        "Canvas captured as a static bitmap where accessible. Verify its visible state.",
      );
    } else if (el.localName === "img") {
      const image = el as HTMLImageElement;
      const src = image.currentSrc || image.getAttribute("src") || "";
      const embedded = src.match(svgData);
      if (embedded) {
        kind = "svg";
        const raw = embedded[1]
          ? new TextDecoder().decode(
              Uint8Array.from(atob(embedded[2]), (c) => c.charCodeAt(0)),
            )
          : decodeURIComponent(embedded[2]);
        data = sanitizeSvg(raw, warn);
      } else if (raster.test(src)) data = src;
      else if (
        image.complete &&
        image.naturalWidth &&
        image.naturalWidth * image.naturalHeight <= maxPixels
      ) {
        // Reuse already-loaded pixels. No remote fetch, no CORS bypass.
        const canvas = el.ownerDocument.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(image, 0, 0);
          data = canvas.toDataURL("image/png");
        }
      }
    }
  } catch {
    /* Browser denied pixel access or invalid source. */
  }
  if (
    !data ||
    data.length > maxBytes ||
    (kind === "image" && !raster.test(data))
  ) {
    warn(
      "A visual is inaccessible, unsafe or too large. A placeholder is included.",
    );
    return;
  }
  return {
    type: "media",
    kind,
    data,
    alt,
    ...dims,
    ...(kind === "svg" ? { background: backdrop(el) } : {}),
  };
}
