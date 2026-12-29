// Google Docs uses UTF-16 character offsets into a sparse table of functions.
export const docsMime =
  "application/x-vnd.google-docs-document-slice-clip+wrapped";
const styleTypes =
  "autogen bookmark_range cell code_snippet collapsed_heading column_sector comment doco_anchor document equation equation_function esignature_signers field footnote headings horizontal_rule ignore_spellcheck import_warnings language link list markup named_range paragraph row suppress_feature tbl text";
const metaTypes =
  "agent_content ai_suggestion autocorrect collapsed_content composing_decoration composing_region draft_comment ignore_word on_canvas_nudges preview_diff revision_diff spellcheck voice_corrections voice_dotted_span";
const limits = new Map(
  Object.entries({
    "∫": "intab",
    "∮": "ointab",
    "∑": "sumab",
    "∏": "prodab",
    "∐": "coprodab",
  }),
);
const symbols = new Map(
  Object.entries({
    "∂": "partial",
    "→": "rightarrow",
    "←": "leftarrow",
    "∞": "infty",
    "∇": "nabla",
    "±": "pm",
    "×": "times",
    "≤": "leq",
    "≥": "geq",
    "≠": "neq",
    "⋅": "cdot",
  }),
);
const accents = new Map(
  Object.entries({
    "^": "hat",
    "→": "vec",
    "¯": "overline",
    "‾": "overline",
    "~": "tilde",
  }),
);

export class UnsupportedEquation extends Error {}

export function docsEquation(xml: string) {
  const root = new DOMParser().parseFromString(
    xml,
    "application/xml",
  ).documentElement;
  if (root.localName !== "math")
    throw new UnsupportedEquation("Missing MathML");
  let text = "\x1a";
  const functions: { eqfs_c: string }[] = [];
  function mark(name: string, token: string) {
    functions[text.length] = { eqfs_c: "\\" + name };
    text += token;
  }
  function group(name: string, args: (Element | undefined)[]) {
    mark(name, "\x19");
    args.forEach((arg, i) => {
      if (i) text += "\x1d";
      if (arg) visit(arg);
    });
    text += "\x1b";
  }
  function visit(el: Element) {
    const [a, b, c] = el.children;
    const value = el.textContent ?? "";
    const tag = el.localName;
    switch (tag) {
      case "semantics":
        if (a) {
          visit(a);
          return;
        }
        break;
      case "math":
      case "mrow":
      case "mstyle":
      case "mpadded":
        for (const child of el.children) visit(child);
        return;
      case "mi":
      case "mn":
      case "mo":
      case "mtext": {
        if (/[\x00-\x1f]/.test(value)) break;
        const symbol = symbols.get(value);
        if (symbol) mark(symbol, "\x1f");
        else text += value;
        return;
      }
      case "mspace":
        if (!el.getAttribute("width")?.startsWith("-")) text += " ";
        return;
      case "mfrac":
        if (
          a &&
          b &&
          !el.hasAttribute("linethickness") &&
          el.getAttribute("bevelled") !== "true"
        )
          return group("frac", [a, b]);
        break;
      case "msqrt":
        mark("sqrt", "\x19");
        for (const child of el.children) visit(child);
        text += "\x1b";
        return;
      case "mroot":
        if (a && b) return group("rootof", [b, a]);
        break;
      case "mover":
      case "munder":
      case "munderover":
      case "msub":
      case "msup":
      case "msubsup": {
        if (!a || !b) break;
        const op = limits.get(a.textContent ?? "");
        if (op)
          return group(
            op,
            tag === "msup" || tag === "mover" ? [undefined, b] : [b, c],
          );
        if (tag === "mover") {
          if (!b.textContent?.trim()) return visit(a);
          const accent = accents.get(b.textContent ?? "");
          if (accent) return group(accent, [a]);
          break;
        }
        if (tag === "munder" || tag === "munderover") break;
        // mhchem positions a script on a zero-width phantom after the atom.
        if (
          a.matches('mpadded[width="0px"]') &&
          a.querySelector("mphantom") &&
          /[A-Za-z]$/.test(text)
        ) {
          const atom = el.ownerDocument.createElement("mi");
          atom.textContent = text.slice(-1);
          text = text.slice(0, -1);
          return group(
            tag === "msub"
              ? "subscript"
              : tag === "msup"
                ? "superscript"
                : "subsuperscript",
            c ? [atom, b, c] : [atom, b],
          );
        }
        if (tag === "msubsup" && !c) break;
        return group(
          tag === "msub"
            ? "subscript"
            : tag === "msup"
              ? "superscript"
              : "subsuperscript",
          c ? [a, b, c] : [a, b],
        );
      }
    }
    throw new UnsupportedEquation(tag);
  }
  visit(root);
  if (text.length <= 1 || text.length > 16000)
    throw new UnsupportedEquation("Invalid equation length");
  const empty = (stsl_type: string) => ({ stsl_type, stsl_styles: [] });
  const styles = styleTypes.split(" ").map((type) => {
    const values =
      type === "equation"
        ? [{ eqs_p: "$" }]
        : type === "equation_function"
          ? functions
          : [];
    if (!values.length) return empty(type);
    return {
      stsl_type: type,
      stsl_styles: values,
      stsl_trailingType: type,
      stsl_trailing: values.at(-1),
    };
  });
  const resolved = {
    dsl_spacers: text + "\x1e",
    dsl_styleslices: styles,
    dsl_metastyleslices: metaTypes.split(" ").map(empty),
    dsl_suggestedinsertions: { sgsl_sugg: [] },
    dsl_suggesteddeletions: { sgsl_sugg: [] },
    dsl_entitypositionmap: {},
    dsl_entitymap: {},
    dsl_entitytypemap: {},
    dsl_drawingrevisionaccesstokenmap: {},
    dsl_relateddocslices: {},
    dsl_nestedmodelmap: {},
  };
  return JSON.stringify({
    dih: 0,
    data: JSON.stringify({ resolved, autotext_content: {} }),
    edi: "",
    edrk: "",
    dct: "kix",
    ds: false,
    cses: false,
    sm: "other",
    si: "",
  });
}

// ClipboardItem web custom formats use a different MIME namespace. The copy
// event lets Chrome write the exact DataTransfer type Docs consumes on paste.
export function copyDocs(xml: string, plain: string) {
  const data = docsEquation(xml);
  let written = false;
  function write(event: ClipboardEvent) {
    if (!event.clipboardData) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    event.clipboardData.setData("text/plain", plain);
    event.clipboardData.setData(docsMime, data);
    written = true;
  }
  window.addEventListener("copy", write, true);
  try {
    if (!document.execCommand("copy") || !written)
      throw Error("Clipboard unavailable");
  } finally {
    window.removeEventListener("copy", write, true);
  }
}
