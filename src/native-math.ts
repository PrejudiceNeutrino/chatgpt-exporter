import { sanitizeMath } from "./extract/markup";
import { useTypesetSource } from "./extract/math";
import type { MathNode } from "./model";

// Chromium supports MathML Core. Materialize additional presentation rules
// in both the print preview and the local Word image fallback.
export function nativeMath(node: MathNode) {
  const safe = node.mathml && sanitizeMath(node.mathml);
  if (!safe) return;
  const math = document.importNode(
    new DOMParser().parseFromString(safe, "application/xml").documentElement,
    true,
  );
  // MathML Core omits inherited variant and bevelled fraction styling.
  for (const token of math.querySelectorAll("mi,mn,mo,mtext")) {
    const variant = token.closest("[mathvariant]")?.getAttribute("mathvariant");
    if (!variant) continue;
    token.setAttribute("mathvariant", "normal");
    const css = (token as HTMLElement).style;
    if (variant.includes("bold")) css.fontWeight = "700";
    if (variant.includes("italic")) css.fontStyle = "italic";
  }
  for (const frac of math.querySelectorAll('mfrac[bevelled="true"]')) {
    if (frac.children.length !== 2) continue;
    const row = document.createElementNS(math.namespaceURI, "mrow");
    const slash = document.createElementNS(math.namespaceURI, "mo");
    slash.textContent = "/";
    row.append(frac.children[0], slash, frac.children[1]);
    frac.replaceWith(row);
  }

  for (const table of math.querySelectorAll("mtable")) {
    const lines = (key: string) =>
      (table.getAttribute(key) ?? "none").trim().split(/\s+/);
    const cols = lines("columnlines"),
      rows = lines("rowlines");
    const rule = (list: string[], i: number) => {
      const line = list[Math.min(i, list.length - 1)];
      return line === "solid" || line === "dashed"
        ? "0.06em " + line + " currentColor"
        : "";
    };
    Array.from(table.children).forEach((row, i) => {
      Array.from(row.children).forEach((cell, j) => {
        const style = (cell as HTMLElement).style;
        if (j > 0) style.borderLeft = rule(cols, j - 1);
        if (i > 0) style.borderTop = rule(rows, i - 1);
      });
    });
  }
  return math;
}

export function equationLabel(node: MathNode) {
  if (node.tex && useTypesetSource(node)) return node.tex;
  const math = nativeMath(node);
  math?.querySelectorAll("annotation").forEach((el) => el.remove());
  return math?.textContent?.trim() || "Equation";
}
