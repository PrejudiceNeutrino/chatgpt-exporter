import katex from "katex";
import "katex/contrib/mhchem";
import type { MathNode } from "../model";
import { sanitizeMath } from "./markup";

type Warn = (message: string) => void;
function presentation(xml: string) {
  const tree = new DOMParser().parseFromString(xml, "application/xml");
  tree.querySelectorAll("annotation").forEach((n) => n.remove());
  for (const el of Array.from(
    tree.querySelectorAll("semantics,mrow"),
  ).reverse()) {
    if (!el.attributes.length && el.children.length === 1)
      el.replaceWith(el.children[0]);
  }
  return tree.documentElement.innerHTML.replace(/>\s+</g, "><");
}

const compatibility = new WeakMap<MathNode, boolean>();
// Word consumes the captured presentation tree. KaTeX can lay it out for
// PDF and image export only when the supplied TeX describes that same tree.
export function useTypesetSource(node: MathNode) {
  if (!node.tex) return false;
  if (!node.mathml) return true;
  const cached = compatibility.get(node);
  if (cached !== undefined) return cached;
  const generated = formula(node.tex, node.display, () => {}).mathml;
  const same =
    !!generated &&
    (generated === node.mathml ||
      presentation(generated) === presentation(node.mathml));
  compatibility.set(node, same);
  return same;
}

export function formula(
  tex: string,
  display: boolean,
  warn: Warn,
  native?: Element,
): MathNode {
  let mathml =
    native && sanitizeMath(new XMLSerializer().serializeToString(native));
  if (!mathml && tex.trim()) {
    try {
      let rejected = false;
      const html = katex.renderToString(tex, {
        output: "mathml",
        displayMode: display,
        trust: () => {
          rejected = true;
          return false;
        },
        throwOnError: true,
        strict: "ignore",
        maxSize: 50,
        maxExpand: 1000,
      });
      // KaTeX paints refused commands red instead of throwing. A red
      // command name can silently replace its operands, so keep source.
      if (!rejected)
        mathml = sanitizeMath(
          html.slice(html.indexOf("<math"), html.lastIndexOf("</math>") + 7),
        );
    } catch {
      /* Literal TeX is the portable fallback. */
    }
  }
  if (!mathml)
    warn("Some equations could not be parsed. Their source is preserved.");
  if (!tex && mathml)
    warn("An equation has MathML only. Original TeX is unavailable.");
  const node: MathNode = {
    type: "math",
    display,
    tex,
    mathml: mathml || undefined,
  };
  if (native && mathml && tex && !useTypesetSource(node))
    warn(
      "Captured MathML differs from the LaTeX rendering. The document uses the captured notation. Check the equation source before reusing it.",
    );
  return node;
}

export const mathSelector =
  ".katex-display, .katex, .katex-error, math, mjx-container, [data-tex], [data-latex], [data-math], script[type^='math/tex']";
export function equationElement(el: Element, warn: Warn): MathNode {
  const native = el.localName === "math" ? el : el.querySelector("math");
  const display =
    el.classList.contains("katex-display") ||
    native?.getAttribute("display") === "block" ||
    el.getAttribute("data-display") === "true" ||
    el.getAttribute("display") === "true" ||
    !!el.getAttribute("type")?.includes("mode=display");
  const tex =
    el.querySelector(
      'annotation[encoding="application/x-tex" i],annotation[encoding="application/x-latex" i]',
    )?.textContent ||
    el.getAttribute("data-tex") ||
    el.getAttribute("data-latex") ||
    (!/^(?:true|false|inline|block|display)$/.test(
      el.getAttribute("data-math") ?? "",
    ) &&
      el.getAttribute("data-math")) ||
    (el.localName === "script" || el.classList.contains("katex-error")
      ? el.textContent
      : "") ||
    "";
  const node = formula(tex, display, warn, native ?? undefined);
  return node;
}

export function readMath(element: Element): MathNode | undefined {
  const found =
    element.closest(mathSelector) ?? element.querySelector(mathSelector);
  if (!found) return;
  const outer =
    found.closest(".katex-display") ?? found.closest(".katex") ?? found;
  const node = equationElement(outer, () => {});
  if (!node.tex && !node.mathml) return;
  return node;
}

// Group raw TeX only inside explicit delimiters. Avoid currency amounts,
// respect escaped delimiters and retain the original expression verbatim.
export function* splitMath(
  text: string,
  warn: Warn,
): Generator<string | MathNode> {
  const delimiters = /\\[([]|\$\$?/g;
  let last = 0;
  for (
    let match = delimiters.exec(text);
    match;
    match = delimiters.exec(text)
  ) {
    const open = match[0];
    if (escaped(text, match.index)) continue;
    const start = delimiters.lastIndex;
    const close = open === "\\(" ? "\\)" : open === "\\[" ? "\\]" : open;
    let end = text.indexOf(close, start);
    while (end !== -1 && escaped(text, end)) end = text.indexOf(close, end + 1);
    if (end === -1) continue;
    const tex = text.slice(start, end);
    if (!tex.trim()) continue;
    if (
      open === "$" &&
      (/^\s|\s$|\n/.test(tex) || /\d/.test(text[end + 1] ?? ""))
    )
      continue;
    if (match.index > last) yield text.slice(last, match.index);
    yield formula(tex, open === "$$" || open === "\\[", warn);
    last = delimiters.lastIndex = end + close.length;
  }
  if (last < text.length) yield text.slice(last);
}
function escaped(text: string, index: number) {
  let count = 0;
  for (let i = index - 1; i >= 0 && text[i] === "\\"; i--) count++;
  return count % 2 === 1;
}
