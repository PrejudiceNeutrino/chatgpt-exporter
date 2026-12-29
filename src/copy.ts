import { copyDocs } from "./docs-clipboard";
import katex from "katex";
import "katex/contrib/mhchem";
import css from "katex/dist/katex.css?inline";
import { nativeMath } from "./native-math";
import { useTypesetSource } from "./extract/math";
import type { MathNode } from "./model";

// Render only a freshly typeset equation, never page markup. Keep a generous
// drawing area and crop to actual ink to include tall radicals and accents.
export async function equationPng(
  node: MathNode,
  variant: "export" | "image" = "export",
): Promise<Blob> {
  const formula = document.createElement("div");
  formula.style.cssText =
    "font:42px serif;display:inline-block;white-space:nowrap;padding:28px;color:black";
  if (!useTypesetSource(node)) {
    const math = nativeMath(node);
    // Reject browser MathML features whose presentation we cannot recover.
    // A partial drawing is worse than preserving the original source.
    const raw =
      node.mathml &&
      new DOMParser().parseFromString(node.mathml, "application/xml");
    const unsupportedVariant =
      raw &&
      Array.from(raw.querySelectorAll("[mathvariant]")).some(
        (el) =>
          !["normal", "italic", "bold", "bold-italic"].includes(
            el.getAttribute("mathvariant")!,
          ),
      );
    const unsafeLayout =
      "mfenced,malignmark,maligngroup,[linebreak],[mathsize],[scriptsizemultiplier],[scriptminsize],[frame]";
    if (
      !math ||
      unsupportedVariant ||
      math.matches(unsafeLayout) ||
      math.querySelector(unsafeLayout) ||
      math.querySelector("merror,menclose,mlabeledtr,[columnspan],[rowspan]")
    )
      throw Error("No supported image rendering");
    formula.append(math);
  } else {
    let refused = false;
    katex.render(node.tex, formula, {
      output: "html",
      trust: () => {
        refused = true;
        return false;
      },
      throwOnError: true,
      strict: "ignore",
      maxExpand: 1000,
      maxSize: 50,
      displayMode: node.display,
    });
    if (refused) throw Error("Unsupported command");
  }
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="1536"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>' +
    css.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
    "</style>" +
    new XMLSerializer().serializeToString(formula) +
    "</div></foreignObject></svg>";
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
  let left = image.width,
    right = -1,
    top = image.height,
    bottom = -1;
  for (let i = 3; i < pixels.length; i += 4)
    if (pixels[i]) {
      const x = (i >> 2) % image.width,
        y = Math.floor((i >> 2) / image.width);
      left = Math.min(x, left);
      right = Math.max(x, right);
      top = Math.min(y, top);
      bottom = Math.max(y, bottom);
    }
  if (
    right < 0 ||
    left < 2 ||
    top < 2 ||
    right >= image.width - 2 ||
    bottom >= image.height - 2
  )
    throw Error("Equation cannot fit");
  canvas.width = right - left + 25;
  canvas.height = bottom - top + 25;
  if (variant === "export") {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(image, 12 - left, 12 - top);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) =>
      blob ? resolve(blob) : reject(Error("PNG failed")),
    ),
  );
}

export type CopyKind = "word" | "docs" | "image" | "latex";
export function copyEquation(node: MathNode, kind: CopyKind) {
  if (kind === "latex") return navigator.clipboard.writeText(node.tex);
  if (kind === "docs") return copyDocs(node.mathml ?? "");
  if (kind === "word") {
    if (!node.mathml) throw Error("Missing MathML");
    const xml = new DOMParser().parseFromString(node.mathml, "application/xml");
    xml
      .querySelectorAll("annotation,annotation-xml")
      .forEach((el) => el.remove());
    for (const el of xml.querySelectorAll("semantics")) {
      if (el.firstElementChild) el.replaceWith(el.firstElementChild);
    }
    return navigator.clipboard.writeText(
      new XMLSerializer().serializeToString(xml.documentElement),
    );
  }
  return navigator.clipboard.write([
    new ClipboardItem({ "image/png": equationPng(node, kind) }),
  ]);
}
