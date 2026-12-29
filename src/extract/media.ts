import type { Media } from "../model";
import { sanitizeSvg } from "./markup";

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

function vector(el: Element, warn: Warn) {
  // Capture presentation styles from class-based diagrams without copying
  // stylesheets. Serialized markup is filtered again by sanitizeSvg.
  const copy = el.cloneNode(true) as Element;
  const view = el.ownerDocument.defaultView;
  if (view && el.querySelector("style,[class]")) {
    const all = [el, ...el.querySelectorAll("*")];
    const targets = [copy, ...copy.querySelectorAll("*")];
    all.forEach((node, i) => {
      const css = view.getComputedStyle(node);
      for (const key of [
        "fill",
        "stroke",
        "stroke-width",
        "stroke-dasharray",
        "color",
        "font-size",
        "font-family",
        "text-anchor",
        "opacity",
        "stop-color",
        "stop-opacity",
        "visibility",
      ]) {
        const value = css.getPropertyValue(key);
        if (value && !value.includes("url("))
          targets[i].setAttribute(key, value);
      }
    });
  }
  return sanitizeSvg(new XMLSerializer().serializeToString(copy), warn);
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
      if (canvas.width * canvas.height <= maxPixels)
        data = canvas.toDataURL("image/png");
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
  return { type: "media", kind, data, alt, ...dims };
}
