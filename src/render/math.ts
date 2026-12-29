import katex from "katex";
import "katex/contrib/mhchem";
import type { MathNode, Typography } from "../model";
import { escapeXml as x } from "./xml";

export function mathTree(node: MathNode) {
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
      strict: "ignore",
      maxSize: 50,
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
export function equationWidthEm(node: MathNode, size: number): number {
  return extent(mathTree(node), size);
}
const prop = (name: string, value: string) =>
  `<m:${name} m:val="${x(value)}"/>`;
const arg = (body: string) => tag("e", body);
const accents: Record<string, string> = {
  "→": "\u20d7",
  "←": "\u20d6",
  "↔": "\u20e1",
  "↼": "\u20d0",
  "⇀": "\u20d1",
  "˘": "\u0306",
  "´": "\u0301",
  ˋ: "\u0300",
  "˚": "\u030a",
  "°": "\u030a",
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
const isPhantomBase = (el?: Element | null) =>
  el?.localName === "mpadded" &&
  el.children.length === 1 &&
  el.firstElementChild?.localName === "mphantom" &&
  el.textContent === "X";

function spaceEm(el: Element, size: number) {
  const raw = el.getAttribute("width") || "0";
  const names = [
    "veryverythin",
    "verythin",
    "thin",
    "medium",
    "thick",
    "verythick",
    "veryverythick",
  ];
  const named = names.findIndex((name) => raw === name + "mathspace");
  if (named !== -1) return (named + 1) / 18;
  const width = Number.parseFloat(raw);
  if (raw.endsWith("px")) return (width * 0.75) / size;
  if (raw.endsWith("pt")) return width / size;
  if (raw.endsWith("ex")) return width * 0.45;
  if (raw.endsWith("mu")) return width / 18;
  if (raw.endsWith("em") || raw === "0") return width;
  return Number.NaN;
}

// Approximate the actual horizontal extent in em. A fraction occupies its
// wider argument, a matrix the sum of its widest cells in each column.
function extent(el: Element, size: number): number {
  const kind = el.localName;
  if (kind === "semantics" && el.firstElementChild)
    return extent(el.firstElementChild, size);
  if (kind === "mphantom" || kind === "annotation") return 0;
  if (kind === "mspace") return Math.max(0, spaceEm(el, size) || 0);
  if (kind === "mtable") {
    const widths: number[] = [];
    for (const row of el.children)
      Array.from(row.children).forEach((c, i) => {
        widths[i] = Math.max(widths[i] || 0, extent(c, size));
      });
    return widths.reduce((n, w) => n + w + 0.95, 0);
  }
  if (kind === "mo")
    return Math.max(1.15, [...(el.textContent || "")].length * 0.65);
  if (!el.children.length) return [...(el.textContent || "")].length * 0.62;
  const lengths = Array.from(el.children, (c) => extent(c, size));
  if (kind === "mfrac" && el.getAttribute("bevelled") !== "true")
    return Math.max(...lengths) + 0.32;
  if (kind === "mroot") return lengths[0] + 0.55 * lengths[1] + 0.9;
  if (scripts.includes(kind)) {
    const scriptWidth = Math.max(...lengths.slice(1)) * 0.77;
    return kind.startsWith("ms")
      ? lengths[0] + scriptWidth
      : Math.max(lengths[0], scriptWidth);
  }
  return lengths.reduce((s, n) => s + n, kind === "msqrt" ? 1 : 0);
}

// Split before a binary operator at the outermost level. KaTeX emits
// non-stretchy parentheses as sibling tokens, so DOM depth alone is unsafe.
function wrap(
  root: Element,
  width: number,
  size: number,
): Element[][] | undefined {
  if (!Number.isFinite(width)) return;
  let expr = root;
  while (
    expr.firstElementChild &&
    (expr.localName === "semantics" ||
      (expr.children.length === 1 &&
        ["math", "mrow", "mstyle"].includes(expr.localName)))
  ) {
    expr = expr.firstElementChild;
  }
  const total = extent(expr, size);
  if (total <= width) return;
  const groups: Element[][] = [[]];
  let depth = 0,
    bar = false;
  if (["mrow", "math", "mstyle"].includes(expr.localName)) {
    for (const child of expr.children) {
      const op = child.localName === "mo" ? child.textContent || "" : "";
      if (/^[([{⟨⌈⌊]$/.test(op)) depth++;
      if (/^[)\]}⟩⌉⌋]$/.test(op)) depth--;
      if (/^[|∣‖∥]$/.test(op)) bar = !bar;
      const last = groups.at(-1)!;
      if (
        !depth &&
        !bar &&
        last.length &&
        /^[+\-=−]$/.test(op) &&
        last.at(-1)?.localName !== "mo"
      )
        groups.push([]);
      groups.at(-1)!.push(child);
    }
  }
  if (groups.length === 1 || depth || bar) {
    if (total > width * 1.15) throw Error("Equation exceeds available width");
    return;
  }
  const lines: Element[][] = [[]];
  let used = 0;
  for (const part of groups) {
    const length = part.reduce((n, e) => n + extent(e, size), 0);
    if (length > width * 1.15) throw Error("Unsplittable equation term");
    if (used && length + used > width) {
      lines.push([]);
      used = 0;
    }
    lines.at(-1)!.push(...part);
    used += length;
  }
  if (lines.length > 1) return lines;
}

// m:aln belongs in the run that starts at the alignment point. A composite
// right side (e.g. a radical) needs a separate alignment run of its own.
function alignedRun(body: string) {
  if (body.startsWith("<m:r><m:rPr>"))
    return body.replace("</m:rPr>", "<m:aln/></m:rPr>");
  return "<m:r><m:rPr><m:aln/></m:rPr><m:t>&#x200B;</m:t></m:r>" + body;
}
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
export function toOmml(
  node: MathNode,
  style: Typography,
  warn: (message: string, changesNotation: boolean) => void = () => {},
  maxEm = Infinity,
) {
  const notices = new Set<string>();
  const notice = (s: string) => notices.add(s);
  if (/\\ce\s*\{[^}]*(?:<<=>|<=>>)/.test(node.tex))
    throw Error("Asymmetric equilibrium arrows");
  const bold = style.weight >= 600;
  const size = Math.round(2 * style.size);
  const runStyle = `<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/><w:color w:val="${x(style.color.slice(1))}"/><w:sz w:val="${size}"/></w:rPr>`;
  function run(value: string, variant: string, normal = false) {
    if (!value || value === "\u2061") return "";
    if (value.includes("\u2063")) {
      // KaTeX encodes negative glue as a positive Unicode space followed
      // by an invisible separator. Word cannot apply that negative width.
      notice("Word approximates negative mathematical spacing.");
      value = value.replace(/[\u2000-\u200a]*\u2063/g, "");
      if (!value) return "";
    }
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
        normal && variant === "normal"
          ? "<m:nor/>"
          : (family ? prop("scr", family) : "") +
              prop("sty", strong ? (italic ? "bi" : "b") : italic ? "i" : "p"),
      ) +
        runStyle +
        `<m:t xml:space="preserve">${x(value)}</m:t>`,
    );
  }
  function isotope(first: Element, second: Element, atom: Element) {
    // mhchem pads both prescripts twice. Match the visible values against
    // the first, entirely hidden pair before using native Word prescripts.
    if (
      second?.localName !== "msubsup" ||
      !isPhantomBase(second.firstElementChild) ||
      !atom ||
      !["mi", "mrow"].includes(atom.localName)
    )
      throw Error("Malformed isotope");
    const slots = [1, 2].map((pos) => {
      const hidden = first.children[pos].querySelector("mphantom");
      const visible = second.children[pos].querySelector('[lspace="-1width"]');
      if (!hidden || !visible || hidden.textContent !== visible.textContent)
        throw Error("Mismatched isotope position");
      return convert(visible);
    });
    return tag(
      "sPre",
      tag("sub", slots[0]) + tag("sup", slots[1]) + arg(convert(atom)),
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
      if (scripted && isPhantomBase(base)) {
        if (
          name === "msubsup" &&
          child.children[1]?.querySelector("mphantom")
        ) {
          out.push(isotope(child, nodes[i + 1], nodes[i + 2]));
          i += 2;
          continue;
        }
        const [lower, upper] = indices(child);
        while (out.at(-1) === "") out.pop();
        const next = nodes[i + 1];
        if (
          name === "msub" &&
          next?.localName === "msup" &&
          isPhantomBase(next.firstElementChild)
        ) {
          out.push(script("msubsup", out.pop() || "", lower, indices(next)[1]));
          i++;
        } else out.push(script(name, out.pop() || "", lower, upper));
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
    const align = (el.getAttribute("columnalign") || "center")
      .trim()
      .split(/\s+/);
    const zeroGap = /^0(?:em|pt|px)?(?:\s|$)/.test(
      el.getAttribute("columnspacing") || "",
    );
    const paired =
      align.length % 2 === 0 &&
      align.every((val, i) => val === (i % 2 ? "left" : "right"));
    if (
      zeroGap &&
      (paired || (count === 1 && el.getAttribute("rowspacing") === "0.25em"))
    ) {
      const numbered = count === align.length + 3;
      if (!numbered && count !== align.length)
        throw Error("Unexpected equation cell structure");
      if (numbered)
        notice("Automatic equation numbering requires review in Word.");
      const body = rows
        .map((row) => {
          const cells = Array.from(row.children);
          if (cells.some((c) => c.localName !== "mtd"))
            throw Error("Invalid equation cell");
          if (numbered) {
            if (
              cells[0].textContent ||
              cells.at(-1)?.textContent ||
              cells.at(-2)?.textContent
            )
              throw Error("Unsupported numbered expression");
            cells.splice(-2);
            cells.shift();
          }
          const content = cells
            .map((cell, i) => {
              const part = convert(cell);
              return i % 2
                ? alignedRun(part)
                : (i ? run("\u2003", "normal") : "") + part;
            })
            .join("");
          return arg(content);
        })
        .join("");
      return tag("eqArr", body);
    }
    const cols = Array.from({ length: count }, (_, i) =>
      tag(
        "mc",
        tag(
          "mcPr",
          prop("count", "1") +
            prop(
              "mcJc",
              ["left", "right"].includes(align[i] || align.at(-1)!)
                ? align[i] || align.at(-1)!
                : "center",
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
        el.closest("[mathvariant]")?.getAttribute("mathvariant") ??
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
    if (name === "semantics") {
      if (
        kids
          .slice(1)
          .some((k) => !["annotation", "annotation-xml"].includes(k.localName))
      )
        throw Error("Unexpected equation content");
      return convert(a);
    }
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
        return fence(a.textContent || "", "", sequence(kids.slice(1)));
      }
      if (z?.getAttribute("fence") === "true" && kids.length > 1)
        return fence("", z.textContent || "", sequence(kids.slice(0, -1)));
      return sequence(kids);
    }
    if (name === "mfrac" && kids.length === 2) {
      const thickness = el.getAttribute("linethickness")?.trim();
      const noBar = /^(?:0+\.?0*|\.0+)(?:px|em|ex|pt|%)?$/.test(
        thickness || "",
      );
      const bevelled = el.getAttribute("bevelled") === "true";
      if (noBar && bevelled) throw Error("Unsupported unruled skewed fraction");
      if (thickness && !noBar && thickness !== "medium")
        notice("Word uses its own fraction rule thickness.");
      const type = noBar ? "noBar" : bevelled ? "skw" : null;
      return tag(
        "f",
        (type ? tag("fPr", prop("type", type)) : "") +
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
    if (name === "malignmark" || name === "maligngroup") return alignedRun("");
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
      (name === "mover" || name === "munder") &&
      kids.length === 2 &&
      b.localName === "mo"
    ) {
      const accent = b.textContent || "";
      const pos = name === "mover" ? "top" : "bot";
      if (accent === "‾" || (accent === "_" && name === "munder"))
        return tag("bar", tag("barPr", prop("pos", pos)) + arg(convert(a)));
      if (["⏞", "⏟", "⏜", "⏝"].includes(accent))
        return tag(
          "groupChr",
          tag("groupChrPr", prop("chr", accent) + prop("pos", pos)) +
            arg(convert(a)),
        );
      if (
        el.getAttribute(name === "mover" ? "accent" : "accentunder") ===
          "true" ||
        /^[\u0300-\u036F\u20D0-\u20FF]$/.test(accent)
      ) {
        if ([...accent].length !== 1) throw Error("Complex accent");
        if (name === "munder")
          return tag(
            "groupChr",
            tag("groupChrPr", prop("chr", accent) + prop("pos", pos)) +
              arg(convert(a)),
          );
        return tag(
          "acc",
          tag("accPr", prop("chr", accents[accent] || accent)) +
            arg(convert(a)),
        );
      }
    }
    if (scripts.includes(name)) {
      const [lower, upper] = indices(el);
      return script(name, convert(a), lower, upper);
    }
    if (name === "mspace") {
      const width = spaceEm(el, style.size);
      if (!Number.isFinite(width) || width < 0 || width > 64) {
        notice("Word approximates unusual mathematical spacing.");
        return "";
      }
      const spaces = [
        "",
        "\u200a",
        "\u2009",
        "\u2005",
        "\u2004",
        "\u2005\u2009",
        "\u2002",
        "\u2002\u200a",
        "\u2002\u2009",
        "\u2002\u2005",
        "\u2002\u2004",
        "\u2002\u2004\u200a",
      ];
      const units = Math.round(width * 12);
      return run(
        "\u2003".repeat(Math.floor(units / 12)) + spaces[units % 12],
        "normal",
      );
    }
    throw Error("Unsupported math node " + name);
  }
  const root = mathTree(node);
  if (
    root.querySelector("[mathcolor],[mathbackground],[mathsize]") ||
    root.matches("[mathcolor],[mathbackground],[mathsize]")
  )
    notice(
      "Word applies the equation preset to embedded color and size changes.",
    );
  if (root.querySelector("[linebreak=newline]"))
    notice("Word may reposition explicit equation line breaks.");
  const lines = node.display ? wrap(root, maxEm, style.size) : undefined;
  if (lines)
    warn("Word wrapped a long equation at top-level operators.", false);
  const result = lines
    ? tag("eqArr", lines.map((line) => arg(sequence(line))).join(""))
    : convert(root);
  if (!result) throw Error("Empty equation");
  notices.forEach((message) => warn(message, true));
  return tag("oMath", result);
}
