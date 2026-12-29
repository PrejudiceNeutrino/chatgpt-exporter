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
    // Docs uses the native command \ne for both TeX spellings.
    "≠": "ne",
    "⋅": "cdot",
  }),
);
// Tested as native symbol records, separate from general text styling.
const operators = new Set(["sin", "cos", "tan", "ln", "log", "exp"]);
const uprightSymbols = new Map([
  ["ℏ", "hbar"],
  ["Δ", "Delta"],
  ["Σ", "Sigma"],
  ["Φ", "Phi"],
  ["Ω", "Omega"],
]);
function variantOf(el: Element) {
  return el.closest("[mathvariant]")?.getAttribute("mathvariant");
}

// MathML mi defaults to italic for a single letter and upright for names.
// Only combine simple literal runs. Symbols and mathematical alphabets
// retain their own native representations.
function uprightName(el: Element) {
  if (el.localName !== "mi") return;
  const value = el.textContent ?? "";
  const variant = variantOf(el);
  if (
    (variant === "normal" || (!variant && [...value].length > 1)) &&
    !uprightSymbols.has(value) &&
    value !== "ℓ" &&
    /^[\p{L}\p{N}][\p{L}\p{M}\p{N}]*$/u.test(value) &&
    /\p{L}/u.test(value)
  )
    return value;
}
const accents = new Map(
  Object.entries({
    "\u02d9": "dot",
    "\u00a8": "ddot",
    "\u02c9": "bar",
    "^": "hat",
    "→": "vec",
    "⃗": "vec",
    "¯": "overline",
    "‾": "overline",
    "~": "tilde",
  }),
);

export class UnsupportedEquation extends Error {}

// A Unicode math alphabet keeps the distinction in the native equation's
// actual characters. It does not depend on text formatting surviving paste.
// Some letters predate the Mathematical Alphanumeric Symbols block.
const alphabets = new Map<string, [number, number?, number?]>([
  ["bold", [0x1d400, 0x1d6a8, 0x1d7ce]],
  ["italic", [0x1d434, 0x1d6e2]],
  ["bold-italic", [0x1d468, 0x1d71c]],
  ["script", [0x1d49c]],
  ["bold-script", [0x1d4d0]],
  ["fraktur", [0x1d504]],
  ["bold-fraktur", [0x1d56c]],
  ["double-struck", [0x1d538, undefined, 0x1d7d8]],
  ["sans-serif", [0x1d5a0, undefined, 0x1d7e2]],
  ["bold-sans-serif", [0x1d5d4, 0x1d756, 0x1d7ec]],
  ["sans-serif-italic", [0x1d608]],
  ["sans-serif-bold-italic", [0x1d63c, 0x1d790]],
  ["monospace", [0x1d670, undefined, 0x1d7f6]],
]);
const exceptions: Record<number, string> = {
  0x1d455: "ℎ",
  0x1d49d: "ℬ",
  0x1d4a0: "ℰ",
  0x1d4a1: "ℱ",
  0x1d4a3: "ℋ",
  0x1d4a4: "ℐ",
  0x1d4a7: "ℒ",
  0x1d4a8: "ℳ",
  0x1d4ad: "ℛ",
  0x1d4ba: "ℯ",
  0x1d4bc: "ℊ",
  0x1d4c4: "ℴ",
  0x1d506: "ℭ",
  0x1d50b: "ℌ",
  0x1d50c: "ℑ",
  0x1d515: "ℜ",
  0x1d51d: "ℨ",
  0x1d53a: "ℂ",
  0x1d53f: "ℍ",
  0x1d545: "ℕ",
  0x1d547: "ℙ",
  0x1d548: "ℚ",
  0x1d549: "ℝ",
  0x1d551: "ℤ",
};
const letters = [
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
  "ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡϴΣΤΥΦΧΨΩ∇αβγδεζηθικλμνξοπρςστυφχψω∂ϵϑϰϕϱϖ",
  "0123456789",
];
function styled(value: string, variant: string) {
  const offsets = alphabets.get(variant);
  if (!offsets)
    throw new UnsupportedEquation("Unsupported mathematical font variant");
  return [...value]
    .map((char) => {
      if (/^\s$/u.test(char)) return char;
      for (const [index, alphabet] of letters.entries()) {
        const offset = offsets[index],
          pos = alphabet.indexOf(char);
        if (offset && pos >= 0)
          return exceptions[offset + pos] ?? String.fromCodePoint(offset + pos);
      }
      throw new UnsupportedEquation(
        "No exact Unicode math glyph for this variant",
      );
    })
    .join("");
}

const brackets = new Map([
  ["()", "rbracelr"],
  ["[]", "sbracelr"],
  ["{}", "bracelr"],
  ["\u2223\u2223", "abs"],
  ["||", "abs"],
]);
const scriptTags = new Set(["msub", "msup", "msubsup"]);
const required: Record<string, number> = {
  mfrac: 2,
  mroot: 2,
  msub: 2,
  msup: 2,
  msubsup: 3,
  munder: 2,
  mover: 2,
  munderover: 3,
};
const tokenNames = new Set(["mi", "mn", "mo", "mtext"]);
// KaTeX's binomial has exactly two slots inside a single pair of scalable
// parentheses. Other zero-rule fractions can mean a different stacked layout.
function isBinomial(fraction: Element) {
  const row = fraction.parentElement;
  if (
    fraction.localName !== "mfrac" ||
    fraction.attributes.length !== 1 ||
    fraction.getAttribute("linethickness") !== "0px" ||
    fraction.childElementCount !== 2 ||
    row?.localName !== "mrow" ||
    row.attributes.length ||
    row.childElementCount !== 3 ||
    row.children[1] !== fraction ||
    row.closest("[mathvariant]")
  )
    return false;
  const fence = (node: Element, value: string) =>
    node.localName === "mo" &&
    node.attributes.length === 1 &&
    node.getAttribute("fence") === "true" &&
    node.textContent === value;
  return fence(row.children[0], "(") && fence(row.children[2], ")");
}

function audit(el: Element, depth = 0) {
  const tag = el.localName;
  if (
    depth > 128 ||
    (el.namespaceURI &&
      el.namespaceURI !== "http://www.w3.org/1998/Math/MathML")
  )
    throw new UnsupportedEquation("Invalid MathML tree");
  const token = tokenNames.has(tag) || tag === "annotation";
  if (token && el.children.length)
    throw new UnsupportedEquation("Nested markup in " + tag);
  if (
    !token &&
    Array.from(el.childNodes).some(
      (n) => n.nodeType !== 1 && n.nodeType !== 8 && n.textContent?.trim(),
    )
  )
    throw new UnsupportedEquation("Unexpected text inside " + tag);
  if (Object.hasOwn(required, tag) && el.childElementCount !== required[tag])
    throw new UnsupportedEquation("Incorrect argument count in " + tag);
  for (const attr of el.attributes) {
    const name = attr.name,
      v = attr.value;
    if (
      name === "xmlns" ||
      (tag === "math" && name === "display") ||
      (tag === "annotation" && name === "encoding")
    )
      continue;
    if (
      name === "mathvariant" &&
      (token || ["mrow", "math", "mstyle"].includes(tag)) &&
      (v === "normal" || alphabets.has(v))
    )
      continue;
    if (
      tag === "mstyle" &&
      ((name === "scriptlevel" && v === "0") ||
        (name === "displaystyle" && v === "true"))
    )
      continue;
    if (
      tag === "mo" &&
      ((name === "fence" && v === "true") ||
        (name === "stretchy" &&
          v === "true" &&
          el.getAttribute("fence") === "true") ||
        (name === "stretchy" && v === "false") ||
        (name === "separator" && v === "true") ||
        (["lspace", "rspace"].includes(name) && v === "0em") ||
        (name === "stretchy" &&
          v === "true" &&
          el.parentElement?.localName === "mover") ||
        (name === "minsize" &&
          v === "3.0em" &&
          el.parentElement?.localName === "mover"))
    )
      continue;
    if (tag === "mover" && name === "accent" && v === "true") continue;
    if (tag === "mspace" && name === "width") continue;
    if (
      tag === "mpadded" &&
      ((name === "width" && ["0px", "+0.6em"].includes(v)) ||
        (name === "lspace" && v === "0.3em") ||
        (name === "height" && v === "0px"))
    )
      continue;
    if (
      tag === "mfrac" &&
      ((name === "linethickness" && (v === "medium" || isBinomial(el))) ||
        (name === "bevelled" && v === "false"))
    )
      continue;
    throw new UnsupportedEquation("Unsupported " + tag + " attribute " + name);
  }
  for (const child of el.children) audit(child, depth + 1);
}

function phantom(el: Element | undefined) {
  const base = el?.firstElementChild;
  return (
    !!el &&
    scriptTags.has(el.localName) &&
    base?.localName === "mpadded" &&
    base.getAttribute("width") === "0px" &&
    base.childElementCount === 1 &&
    base.firstElementChild?.localName === "mphantom" &&
    base.firstElementChild.childElementCount === 1 &&
    base.firstElementChild.firstElementChild?.localName === "mi" &&
    base.textContent === "X"
  );
}

// KaTeX renders \colon with an empty spacing operator and an invisible
// separator. Consume the separator only in this exact presentation sequence.
function normalizeColon(root: Element) {
  for (const spacer of root.querySelectorAll('mo[rspace="0.17em"]')) {
    const gap = spacer.nextElementSibling;
    const colon = gap?.nextElementSibling;
    if (
      spacer.namespaceURI === root.namespaceURI &&
      colon?.nextElementSibling?.matches('mspace[width="0.3333em"]') &&
      spacer.getAttribute("lspace") === "0em" &&
      spacer.attributes.length === 2 &&
      !spacer.hasChildNodes() &&
      spacer.previousElementSibling?.matches('mspace[width="0.1111em"]') &&
      gap?.localName === "mtext" &&
      !gap.attributes.length &&
      !gap.children.length &&
      gap.textContent === "\u2009\u2063" &&
      colon?.localName === "mo" &&
      colon.textContent === ":"
    ) {
      gap.textContent = "\u2009";
      spacer.remove();
    }
  }
}

// mhchem duplicates each left index in an invisible sizing slot, then
// offsets a visible pair. Collapse only the exact pair, with identical
// numeric values. Never discard arbitrary phantom or negative-space content.
function normalizeIsotopes(root: Element) {
  const markers = root.querySelectorAll(
    'msubsup > mpadded[depth="0px"]:nth-child(2)',
  );
  if (markers.length > 64)
    throw new UnsupportedEquation("Too many isotope slots");
  for (const marker of markers) {
    const first = marker.parentElement!;
    const visible = first.nextElementSibling;
    const sub = marker.textContent ?? "";
    const sup = marker.nextElementSibling?.textContent ?? "";
    if (!visible || !/^\d{1,3}$/.test(sub) || !/^\d{1,3}$/.test(sup)) continue;
    const base =
      '<mpadded width="0px"><mphantom><mi>X</mi></mphantom></mpadded>';
    const sizing = (n: string) =>
      '<mpadded height="0px" depth="0px"><mphantom><mn>' +
      n +
      "</mn></mphantom></mpadded>";
    const strut =
      '<mpadded width="0px"><mphantom><mn>2</mn></mphantom></mpadded>';
    const offset = '<mpadded lspace="-1width" width="0px">';
    const reference = new DOMParser().parseFromString(
      '<math xmlns="http://www.w3.org/1998/Math/MathML"><msubsup>' +
        base +
        sizing(sub) +
        sizing(sup) +
        "</msubsup>" +
        "<msubsup>" +
        base +
        "<mrow>" +
        strut +
        offset +
        '<mpadded height="0px"><mn>' +
        sub +
        "</mn></mpadded></mpadded></mrow>" +
        '<mrow><mpadded height="0px">' +
        strut +
        "</mpadded>" +
        offset +
        "<mn>" +
        sup +
        "</mn></mpadded></mrow></msubsup>" +
        "<msubsup><mrow/><mn>" +
        sub +
        "</mn><mn>" +
        sup +
        "</mn></msubsup></math>",
      "application/xml",
    ).documentElement;
    if (
      !first.isEqualNode(reference.children[0]) ||
      !visible.isEqualNode(reference.children[1])
    )
      continue;
    first.replaceWith(reference.children[2]);
    visible.remove();
  }
}

export function docsEquation(xml: string) {
  if (!xml || xml.length > 1_000_000 || /<!DOCTYPE|<!ENTITY/i.test(xml))
    throw new UnsupportedEquation("Invalid MathML");
  const root = new DOMParser().parseFromString(
    xml,
    "application/xml",
  ).documentElement;
  if (root.localName !== "math" || root.querySelector("parsererror"))
    throw new UnsupportedEquation("Missing MathML");
  if (root.querySelector("mtable,mlabeledtr"))
    throw new UnsupportedEquation(
      "Matrices, cases and aligned rows need a visual copy",
    );
  if (root.querySelector("mprescripts,mmultiscripts"))
    throw new UnsupportedEquation(
      "Left-hand isotope indices need a visual copy",
    );

  const tex =
    root.querySelector("semantics > annotation")?.textContent?.trim() ?? "";
  const chemistry = /^\\ce\s*\{/.test(tex) && tex.endsWith("}");
  if (chemistry) normalizeIsotopes(root);
  normalizeColon(root);
  audit(root);
  if (chemistry && /<<=>|<=>>/.test(tex))
    throw new UnsupportedEquation("Asymmetric reaction arrows");
  let text = "\x1a";
  const functions: { eqfs_c: string }[] = [];
  function mark(name: string, token: string) {
    functions[text.length] = { eqfs_c: "\\" + name };
    text += token;
  }
  // A Docs text function is one literal argument inside the equation.
  // Control characters or nested function markers would corrupt its slots.
  function upright(value: string) {
    if (!value.trim() || /[\p{C}\p{Zl}\p{Zp}]/u.test(value))
      throw new UnsupportedEquation("Unsafe native text argument");
    mark("text", "\x19");
    text += value + "\x1b";
  }
  function group(name: string, args: (Element | Element[] | undefined)[]) {
    mark(name, "\x19");
    args.forEach((arg, i) => {
      if (i) text += "\x1d";
      if (!arg) return;
      const start = text.length;
      if (Array.isArray(arg)) sequence(arg);
      else visit(arg);
      if (!text.slice(start).trim())
        throw new UnsupportedEquation("Empty " + name + " argument");
    });
    text += "\x1b";
  }
  function script(base: Element, sub?: Element, sup?: Element) {
    if (sub && sup) return group("subsuperscript", [base, sub, sup]);
    if (sub) return group("subscript", [base, sub]);
    if (sup) return group("superscript", [base, sup]);
    throw new UnsupportedEquation("Missing script");
  }
  function sequence(items: Element[]) {
    const first = items[0],
      last = items.at(-1);
    if (
      first?.matches('mo[fence="true"]') &&
      last?.matches('mo[fence="true"]') &&
      first !== last
    ) {
      const code = brackets.get(
        (first.textContent ?? "") + (last.textContent ?? ""),
      );
      if (
        !code ||
        first.closest("[mathvariant]") ||
        last.closest("[mathvariant]") ||
        first.getAttribute("stretchy") === "false" ||
        last.getAttribute("stretchy") === "false"
      )
        throw new UnsupportedEquation("Unsupported bracket pair");
      return group(code, [items.slice(1, -1)]);
    }
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const name = item.textContent ?? "";
      // Numeric left scripts on an empty base immediately before an element.
      // Never infer a missing base in an arbitrary expression.
      if (
        item.localName === "msubsup" &&
        (!variantOf(item) || variantOf(item) === "normal") &&
        item.firstElementChild?.matches("mrow:empty") &&
        !item.firstElementChild.attributes.length &&
        Array.from(item.children)
          .slice(1)
          .every(
            (n) => n.localName === "mn" && /^\d+$/.test(n.textContent ?? ""),
          ) &&
        items[i + 1]?.matches('mi[mathvariant="normal"]') &&
        /^[A-Z]$/.test(items[i + 1].textContent ?? "")
      ) {
        group("subsuperscript", [
          undefined,
          item.children[1],
          item.children[2],
        ]);
        continue;
      }
      const next = items[i + 1];
      if (
        item.localName === "mi" &&
        next?.localName === "mo" &&
        next.textContent === "\u2061" &&
        !next.attributes.length &&
        /^[A-Za-z]+$/.test(name) &&
        uprightName(item)
      ) {
        if (operators.has(name)) mark(name, "\x1f");
        else upright(name);
        i++;
        continue;
      }
      // mhchem places indices beside an invisible X. Bind to the preceding
      // element in this row, never to already-emitted text from another group.
      if (!phantom(items[i + 1])) {
        let run = uprightName(item);
        if (!run) visit(item);
        else {
          while (i + 1 < items.length) {
            const nextName = uprightName(items[i + 1]);
            if (
              !nextName ||
              phantom(items[i + 2]) ||
              items[i + 2]?.textContent === "\u2061"
            )
              break;
            run += nextName;
            i++;
          }
          upright(run);
        }
        continue;
      }
      if (
        !chemistry ||
        !(
          (["mi", "mrow"].includes(item.localName) &&
            /^[a-z]+$/i.test(item.textContent ?? "")) ||
          (item.localName === "mo" && /^[)\]]$/.test(item.textContent ?? ""))
        )
      )
        throw new UnsupportedEquation("Unbound chemical script");
      let sub: Element | undefined, sup: Element | undefined;
      while (phantom(items[i + 1])) {
        const next = items[++i];
        const [, a, b] = next.children;
        if (next.localName !== "msup") {
          if (sub)
            throw new UnsupportedEquation("Duplicate chemical subscript");
          sub = a;
        }
        if (next.localName !== "msub") {
          if (sup)
            throw new UnsupportedEquation("Duplicate chemical superscript");
          sup = b ?? a;
        }
      }
      script(item, sub, sup);
    }
  }
  function visit(el: Element) {
    const [a, b, c] = el.children;
    const tag = el.localName;
    switch (tag) {
      case "semantics":
        if (
          !a ||
          a.localName === "annotation" ||
          Array.from(el.children)
            .slice(1)
            .some((n) => n.localName !== "annotation")
        )
          break;
        return visit(a);
      case "math":
      case "mrow":
      case "mstyle":
        if (b && isBinomial(b)) return group("binomab", Array.from(b.children));
        return sequence(Array.from(el.children));
      case "mpadded":
        if (
          chemistry &&
          el.childElementCount === 1 &&
          el.attributes.length === 1 &&
          el.getAttribute("height") === "0px" &&
          el.parentElement &&
          scriptTags.has(el.parentElement.localName)
        )
          return visit(a);
        break;
      case "mi":
      case "mn":
      case "mo":
      case "mtext": {
        if (el.hasAttribute("fence"))
          throw new UnsupportedEquation("Unpaired scalable bracket");
        const value = el.textContent ?? "";
        if (
          !value ||
          (tag === "mtext" && /[\p{C}\p{Zl}\p{Zp}]/u.test(value)) ||
          /[\p{Cc}\u2061\u2063\u202a-\u202e\u2066-\u2069]/u.test(value)
        )
          break;
        const variant = variantOf(el);
        if (variant && variant !== "normal") {
          text += styled(value, variant);
          return;
        }
        if (variant === "normal" && tag === "mi") {
          const name = uprightSymbols.get(value);
          if (name) return mark(name, "\x1f");
          // U+2113 is already the requested letterlike symbol. Substituting
          // ASCII l or a mathematical script l would change its identity.
          if (value === "ℓ") {
            text += value;
            return;
          }
        }
        if (uprightName(el) || (tag === "mtext" && value.trim()))
          return upright(value);
        if (
          (variant === "normal" ||
            tag === "mo" ||
            tag === "mtext" ||
            (tag === "mi" && [...value].length > 1)) &&
          /\p{L}/u.test(value)
        )
          throw new UnsupportedEquation(
            "Upright or mixed text needs native styling",
          );
        const symbol = symbols.get(value);
        if (symbol) mark(symbol, "\x1f");
        else text += value;
        return;
      }
      case "mspace": {
        if (el.childElementCount) break;
        const width = el.getAttribute("width");
        if (!width || /^0(?:px|em|pt)?$/.test(width)) return;
        const spaces = new Map([
          ["0.1111em", "\u200a"],
          ["0.3333em", "\u2004"],
          ["1em", "\u2003"],
          ["2em", "\u2003\u2003"],
          ["0.5em", "\u2002"],
          ["thinmathspace", "\u2009"],
        ]);
        const space = spaces.get(width);
        if (!space) break;
        text += space;
        return;
      }
      case "mfrac":
        return group("frac", [a, b]);
      case "msqrt":
        return group("sqrt", [Array.from(el.children)]);
      case "mroot":
        return group("rootof", [b, a]);
      case "mover":
      case "munder":
      case "munderover":
      case "msub":
      case "msup":
      case "msubsup": {
        if (phantom(el)) break;
        if (
          tag === "munder" &&
          a.localName === "mrow" &&
          a.childElementCount === 2 &&
          a.children[0].localName === "mi" &&
          a.children[0].textContent === "lim" &&
          a.children[1].localName === "mo" &&
          a.children[1].textContent === "\u2061" &&
          !a.closest("[mathvariant]") &&
          !a.querySelector("[mathvariant]") &&
          b.localName === "mrow"
        ) {
          const terms = Array.from(b.children);
          const arrows = terms.filter(
            (t) =>
              t.localName === "mo" &&
              t.textContent === "\u2192" &&
              !t.attributes.length,
          );
          if (arrows.length === 1) {
            const at = terms.indexOf(arrows[0]);
            return group("limab", [terms.slice(0, at), terms.slice(at + 1)]);
          }
        }
        const op =
          a.localName === "mo" && !a.hasAttribute("mathvariant")
            ? limits.get(a.textContent ?? "")
            : undefined;
        if (op && !el.hasAttribute("accent"))
          return group(
            op,
            tag === "msup" || tag === "mover" ? [undefined, b] : [b, c],
          );
        if (tag === "mover") {
          if (
            chemistry &&
            a.localName === "mo" &&
            /^[→←↔⇌⇋]$/u.test(a.textContent ?? "") &&
            b.localName === "mpadded" &&
            b.childElementCount === 1 &&
            b.firstElementChild?.localName === "mrow" &&
            !b.firstElementChild.hasChildNodes()
          )
            return visit(a);
          if (
            el.getAttribute("accent") !== "true" ||
            b.localName !== "mo" ||
            b.hasAttribute("mathvariant")
          )
            break;
          const glyph = b.textContent ?? "";
          const accent = accents.get(glyph);
          if (accent) return group(accent, [a]);
          break;
        }
        if (!scriptTags.has(tag)) break;
        return tag === "msup" ? script(a, undefined, b) : script(a, b, c);
      }
    }
    throw new UnsupportedEquation("Unsupported native equation element " + tag);
  }
  visit(root);
  if (!text.slice(1).trim() || text.length > 16000)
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
export function copyDocs(xml: string, _plain?: string) {
  const data = docsEquation(xml);
  let written = false;
  function write(event: ClipboardEvent) {
    if (!event.clipboardData) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    event.clipboardData.clearData();
    event.clipboardData.setData(docsMime, data);
    written = event.clipboardData.getData(docsMime) === data;
  }
  window.addEventListener("copy", write, true);
  try {
    if (!document.execCommand("copy") || !written)
      throw Error("Clipboard unavailable");
  } finally {
    window.removeEventListener("copy", write, true);
  }
}
