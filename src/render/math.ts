import katex from "katex";
import "katex/contrib/mhchem";
import type { MathNode, Typography } from "../model";
import { escapeXml as x } from "./xml";

function mathTree(node: MathNode) {
  let xml = node.mathml;
  if (!xml && node.tex) {
    let blocked = false;
    const result = katex.renderToString(node.tex, {
      displayMode: node.display,
      output: "mathml",
      throwOnError: true,
      trust: () => {
        blocked = true;
        return false;
      },
      maxExpand: 1000,
      maxSize: 100,
    });
    if (blocked) throw Error("Unsafe equation command");
    xml = result.slice(result.indexOf("<math"), result.indexOf("</math>") + 7);
  }
  if (!xml || /<!DOCTYPE/i.test(xml)) throw Error("Missing equation");
  const tree = new DOMParser().parseFromString(xml, "application/xml");
  if (
    tree.documentElement.localName !== "math" ||
    tree.querySelector("parsererror,merror")
  )
    throw Error("Invalid MathML");
  return tree.documentElement;
}

const tag = (name: string, body: string) => `<m:${name}>${body}</m:${name}>`;
const prop = (name: string, value: string) =>
  `<m:${name} m:val="${x(value)}"/>`;
const arg = (body: string) => tag("e", body);
const accents: Record<string, string> = {
  "→": "\u20d7",
  "←": "\u20d6",
  "˙": "\u0307",
  "¨": "\u0308",
  ˉ: "\u0305",
  "¯": "\u0305",
  "^": "\u0302",
  "~": "\u0303",
  ˇ: "\u030c",
};
const scripts = ["msub", "msup", "msubsup", "munder", "mover", "munderover"];
const naries = /^[∫∬∭∮∯∰∑∏∐⋃⋂⋀⋁]$/u;
const limits = (name: "limLow" | "limUpp", base: string, limit: string) =>
  limit ? tag(name, arg(base) + tag("lim", limit)) : base;
function script(type: string, base: string, lower: string, upper: string) {
  if (!base) throw Error("Missing base");
  const sub = tag("sub", lower),
    sup = tag("sup", upper);
  if (type === "msub") return tag("sSub", arg(base) + sub);
  if (type === "msup") return tag("sSup", arg(base) + sup);
  if (type === "msubsup") return tag("sSubSup", arg(base) + sub + sup);
  return limits("limUpp", limits("limLow", base, lower), upper);
}

function fence(begin: string, end: string, body: string) {
  if ([...begin].length > 1 || [...end].length > 1)
    throw Error("Long delimiter");
  const normalized = (str: string) =>
    str === "∣" ? "|" : str === "∥" ? "‖" : str;
  return tag(
    "d",
    tag(
      "dPr",
      prop("begChr", normalized(begin)) +
        prop("endChr", normalized(end)) +
        prop("grow", "1"),
    ) + arg(body),
  );
}

// The converter accepts only a known subset of Presentation MathML. A failure
// replaces the entire equation with its source, never a half-translated tree.
export function toOmml(node: MathNode, style: Typography) {
  const bold = style.weight >= 600;
  const size = Math.round(2 * style.size);
  const runStyle = `<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/><w:color w:val="${x(style.color.slice(1))}"/><w:sz w:val="${size}"/></w:rPr>`;
  function run(value: string, variant: string, normal = false) {
    if (!value || value === "\u2061") return "";
    const italic = variant.includes("italic"),
      strong = bold || variant.includes("bold");
    const family = variant.includes("double-struck")
      ? "double-struck"
      : variant.includes("fraktur")
        ? "fraktur"
        : variant.includes("script")
          ? "script"
          : variant.includes("sans-serif")
            ? "sans-serif"
            : variant === "monospace"
              ? "monospace"
              : null;
    return tag(
      "r",
      tag(
        "rPr",
        normal
          ? "<m:nor/>"
          : (family ? prop("scr", family) : "") +
              prop("sty", strong ? (italic ? "bi" : "b") : italic ? "i" : "p"),
      ) +
        runStyle +
        `<m:t xml:space="preserve">${x(value)}</m:t>`,
    );
  }
  function sequence(nodes: Element[]) {
    const out: string[] = [];
    for (let i = 0; i < nodes.length; i++) {
      const child = nodes[i],
        name = child.localName;
      const scripted = scripts.includes(name);
      const base = scripted ? child.firstElementChild : child;
      // KaTeX mhchem uses a phantom X to position the previous atom's scripts.
      const phantom =
        base?.localName === "mpadded" &&
        base.children.length === 1 &&
        base.firstElementChild?.localName === "mphantom";
      if (scripted && phantom) {
        const [lower, upper] = indices(child);
        while (out.at(-1) === "") out.pop();
        out.push(script(name, out.pop() || "", lower, upper));
        continue;
      }
      const symbol = base?.textContent || "";
      const next = nodes[i + 1];
      if (
        base?.localName === "mo" &&
        naries.test(symbol) &&
        next &&
        next.localName !== "mo" &&
        next.localName !== "mspace" &&
        !naries.test(next.firstElementChild?.textContent || "")
      ) {
        const [sub, sup] = scripted ? indices(child) : ["", ""];
        const operand = convert(next);
        if (operand.trim()) {
          const properties =
            prop("chr", symbol) +
            prop(
              "limLoc",
              name.includes("under") || name.includes("over")
                ? "undOvr"
                : "subSup",
            ) +
            prop("subHide", sub ? "0" : "1") +
            prop("supHide", sup ? "0" : "1");
          out.push(
            tag(
              "nary",
              tag("naryPr", properties) +
                tag("sub", sub) +
                tag("sup", sup) +
                arg(operand),
            ),
          );
          i++;
          continue;
        }
      }
      out.push(convert(child));
    }
    return out.join("");
  }
  function indices(el: Element) {
    const [base, one, two] = el.children;
    if (
      !base ||
      !one ||
      el.children.length !==
        (el.localName === "msubsup" || el.localName === "munderover" ? 3 : 2)
    )
      throw Error("Invalid script");
    if (el.localName === "msup" || el.localName === "mover")
      return ["", convert(one)];
    return [convert(one), two ? convert(two) : ""];
  }
  function matrix(el: Element) {
    const rows = Array.from(el.children);
    const count = rows[0]?.children.length;
    if (
      !count ||
      count > 64 ||
      rows.some(
        (row) => row.localName !== "mtr" || row.children.length !== count,
      ) ||
      el.querySelector("[columnspan],[rowspan]") ||
      ["columnlines", "rowlines", "frame"].some((key) =>
        (el.getAttribute(key) || "none")
          .split(/\s+/)
          .some((line) => line && line !== "none"),
      )
    )
      throw Error("Irregular matrix");
    const align = (el.getAttribute("columnalign") || "center").split(/\s+/);
    const cols = Array.from({ length: count }, (_, i) =>
      tag(
        "mc",
        tag(
          "mcPr",
          prop("count", "1") +
            prop(
              "mcJc",
              ["left", "right"].includes(align[i]) ? align[i] : "center",
            ),
        ),
      ),
    ).join("");
    const props = tag("mPr", prop("plcHide", "1") + tag("mcs", cols));
    return tag(
      "m",
      props +
        rows
          .map((row) =>
            tag(
              "mr",
              Array.from(row.children, (cell) => {
                if (cell.localName !== "mtd")
                  throw Error("Invalid matrix cell");
                return arg(convert(cell));
              }).join(""),
            ),
          )
          .join(""),
    );
  }
  function convert(el: Element): string {
    const name = el.localName,
      text = el.textContent || "",
      kids = Array.from(el.children);
    const [a, b] = kids;
    if (["mi", "mn", "mo", "mtext", "ms"].includes(name)) {
      if (kids.length) throw Error("Non-text token");
      const variant =
        el.getAttribute("mathvariant") ??
        (name === "mi" && [...text].length === 1 ? "italic" : "normal");
      return run(
        name === "ms" ? "“" + text + "”" : text,
        variant,
        name === "mtext",
      );
    }
    if (
      Array.from(el.childNodes).some(
        (n) => n.nodeType === 3 && n.textContent?.trim(),
      )
    )
      throw Error("Unwrapped math text");
    if (name === "semantics") return convert(a);
    if (
      name === "mrow" ||
      name === "math" ||
      name === "mstyle" ||
      name === "mtd" ||
      name === "mpadded"
    ) {
      const z = kids.at(-1);
      if (a?.getAttribute("fence") === "true" && kids.length > 1 && z) {
        if (z.getAttribute("fence") === "true")
          return fence(
            a.textContent || "",
            z.textContent || "",
            sequence(kids.slice(1, -1)),
          );
        if (b.localName === "mtable" && kids.length === 2)
          return fence(a.textContent || "", "", convert(b));
      }
      return sequence(kids);
    }
    if (name === "mfrac" && kids.length === 2) {
      const noBar = /^0(?:px|em|pt|%)?$/.test(
        el.getAttribute("linethickness") || "",
      );
      return tag(
        "f",
        (noBar ? tag("fPr", prop("type", "noBar")) : "") +
          tag("num", convert(a)) +
          tag("den", convert(b)),
      );
    }
    if (name === "msqrt" || (name === "mroot" && kids.length === 2)) {
      const square = name === "msqrt";
      return tag(
        "rad",
        tag("radPr", prop("degHide", square ? "1" : "0")) +
          tag("deg", square ? "" : convert(b)) +
          arg(square ? sequence(kids) : convert(a)),
      );
    }
    if (name === "mtable") return matrix(el);
    if (name === "mfenced") {
      const separator = el.getAttribute("separators") ?? ",";
      if ([...separator].length > 1) throw Error("Multiple separators");
      return fence(
        el.getAttribute("open") ?? "(",
        el.getAttribute("close") ?? ")",
        kids.map(convert).join(run(separator, "normal")),
      );
    }
    if (
      name === "mover" &&
      el.getAttribute("accent") === "true" &&
      kids.length === 2
    ) {
      const accent = b.textContent || "";
      if ([...accent].length !== 1) throw Error("Complex accent");
      return tag(
        "acc",
        tag("accPr", prop("chr", accents[accent] || accent)) + arg(convert(a)),
      );
    }
    if (scripts.includes(name)) {
      const [lower, upper] = indices(el);
      return script(name, convert(a), lower, upper);
    }
    if (name === "mspace") {
      const width = parseFloat(el.getAttribute("width") || "0");
      return width > 0 ? run(width >= 1 ? "\u2003" : "\u2009", "normal") : "";
    }
    throw Error("Unsupported math node " + name);
  }
  const result = convert(mathTree(node));
  if (!result) throw Error("Empty equation");
  return tag("oMath", result);
}
