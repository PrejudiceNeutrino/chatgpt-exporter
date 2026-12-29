import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import katex from "katex";
import "katex/contrib/mhchem";
import { extractDocument, readMath } from "../src/extract";
import { docsMime, UnsupportedEquation } from "../src/docs-clipboard";
import { copyEquation } from "../src/copy";
import type { MathNode } from "../src/model";

type Case = { id: string; domain: string; feature: string; tex: string };
const rawCases = readFileSync("tests/fixtures/docs-equations.json", "utf8");
const cases: Case[] = JSON.parse(rawCases);
const output = "docs/DOCS-EQUATIONS.md";
const liveFile = "tests/fixtures/docs-live-review.json";
const checks = [
  "paste",
  "native",
  "visual",
  "edit",
  "recopy",
  "match",
] as const;
const labels = {
  verified: "Verified native",
  approximation: "Approximation",
  unsupported: "Unsupported",
  unverified: "Unverified",
};
type Review = Record<(typeof checks)[number], boolean> & {
  date: string;
  status: keyof typeof labels;
};
const live: Partial<Record<string, Review>> = existsSync(liveFile)
  ? JSON.parse(readFileSync(liveFile, "utf8"))
  : {};
// Only synthetic reference data enters this digest. A future converter change
// must not silently inherit a live result for a different representation.
const references: Record<string, string> = {};
const referenceFile = "tests/fixtures/docs-reviewed-reference.json";
const outcomes = new Map<string, string>();

function captured({ tex, feature, id }: Case) {
  const katexHTML = katex.renderToString(tex, {
    displayMode: true,
    strict: "error",
    throwOnError: true,
    trust: false,
  });
  const page = new DOMParser().parseFromString(
    '<main><article data-turn="assistant"><div data-message-author-role="assistant" data-message-id="' +
      id +
      '"><div class="markdown"><p>Consider <strong>' +
      feature +
      "</strong>.</p>" +
      katexHTML +
      "<p>Check the notation.</p></div></div></article></main>",
    "text/html",
  );
  const [turn] = extractDocument(page).turns;
  const node = turn.blocks.find((b) => b.type === "math");
  if (!node?.mathml) throw Error("Missing extracted presentation MathML");
  expect(node).toMatchObject({ tex, display: true });
  expect(turn.blocks.map((b) => b.type)).toEqual([
    "paragraph",
    "math",
    "paragraph",
  ]);
  // Compare the hover action with document extraction. The two paths have
  // different entry points and neither should pick up duplicate visual spans.
  const hover = readMath(page.querySelector(".katex-html")!);
  expect(hover).toEqual(node);
  return node;
}

// Exercise the same copy action as the extension, with a local sink in place
// of the system clipboard. Rejected expressions must not write any flavor.
async function copy(node: MathNode) {
  let commands = 0;
  const values = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(document, "execCommand");
  Object.defineProperty(document, "execCommand", {
    configurable: true,
    value: (command: string) => {
      commands++;
      expect(command).toBe("copy");
      const event = new Event("copy", { cancelable: true, bubbles: true });
      Object.defineProperty(event, "clipboardData", {
        value: {
          clearData: () => values.clear(),
          getData: (mime: string) => values.get(mime) ?? "",
          setData: (mime: string, data: string) => values.set(mime, data),
        },
      });
      document.dispatchEvent(event);
      return event.defaultPrevented;
    },
  });
  try {
    await copyEquation(node, "docs");
  } catch (error) {
    if (!(error instanceof UnsupportedEquation)) throw error;
    expect(commands).toBe(0);
    expect(values.size).toBe(0);
    expect(error.message.trim()).not.toBe("");
    return { reason: error.message };
  } finally {
    if (original) Object.defineProperty(document, "execCommand", original);
    else Reflect.deleteProperty(document, "execCommand");
  }
  expect(commands).toBe(1);
  expect([...values.keys()]).toEqual([docsMime]);
  expect(values.has(docsMime)).toBe(true);
  expect(values.has("image/png")).toBe(false);
  return { slice: values.get(docsMime)! };
}

type Style = { eqfs_c?: string; eqs_p?: string };
type Resolved = {
  dsl_spacers: string;
  dsl_styleslices: { stsl_type: string; stsl_styles: (Style | null)[] }[];
};
function inspect(slice: string, xml: string, id: string) {
  const wrapper = JSON.parse(slice);
  expect(wrapper.dct).toBe("kix");
  const data: Resolved = JSON.parse(wrapper.data).resolved;
  const text = data.dsl_spacers;
  const fields = (type: string) =>
    data.dsl_styleslices.find((s) => s.stsl_type === type)!.stsl_styles;
  expect(fields("equation")[0]?.eqs_p).toBe("$");
  const functions = fields("equation_function");
  expect(text[0]).toBe("\x1a");
  expect(text.at(-1)).toBe("\x1e");
  const names: string[] = [];
  const stack: { name: string; slots: number }[] = [];
  const arity = new Map<string, number>([
    ["\\text", 1],
    ["\\frac", 2],
    ["\\binomab", 2],
    ["\\limab", 2],
    ["\\rbracelr", 1],
    ["\\sbracelr", 1],
    ["\\bracelr", 1],
    ["\\abs", 1],
    ["\\rootof", 2],
    ["\\sqrt", 1],
    ["\\superscript", 2],
    ["\\subscript", 2],
    ["\\subsuperscript", 3],
    ["\\intab", 2],
    ["\\ointab", 2],
    ["\\sumab", 2],
    ["\\prodab", 2],
  ]);
  // Index by UTF-16 units, including astral mathematical alphanumerics.
  for (let offset = 1; offset < text.length - 1; offset++) {
    const c = text[offset];
    const name = functions[offset]?.eqfs_c;
    if (c === "\x19" || c === "\x1f") {
      if (!name?.startsWith("\\") || name.length < 2)
        throw Error("Orphaned function at " + offset);
      names.push(name);
      if (c === "\x19") stack.push({ name, slots: 1 });
    } else if (c === "\x1d") {
      if (!stack.length) throw Error("Parameter separator outside a function");
      stack[stack.length - 1].slots++;
    } else if (c === "\x1b") {
      const group = stack.pop();
      if (!group) throw Error("Premature end of function");
      if (arity.has(group.name))
        expect(group.slots).toBe(arity.get(group.name));
    } else if (c.charCodeAt(0) < 32 || c === "�")
      throw Error("Invalid character in native payload");
  }
  expect(stack).toEqual([]);
  expect(functions.filter(Boolean)).toHaveLength(names.length);
  expect(text.length).toBeGreaterThan(2);
  const source = new DOMParser().parseFromString(xml, "application/xml");
  // Compare the independent visual operand stream with the native stream.
  // Docs puts a root index first and wraps accents around their argument.
  // Font differences are checked separately below for the contrast pairs.
  source.querySelectorAll("annotation,mphantom").forEach((el) => el.remove());
  source
    .querySelectorAll("mroot")
    .forEach((root) => root.prepend(root.children[1]));
  const commandGlyph: Record<string, string> = {
    sin: "sin",
    cos: "cos",
    tan: "tan",
    exp: "exp",
    log: "log",
    ln: "ln",
    Delta: "\u0394",
    Sigma: "Σ",
    Phi: "Φ",
    Omega: "Ω",
    hbar: "\u210f",
    partial: "∂",
    rightarrow: "→",
    leftarrow: "←",
    infty: "∞",
    nabla: "∇",
    pm: "±",
    times: "×",
    leq: "≤",
    geq: "≥",
    ne: "≠",
    cdot: "⋅",
    intab: "∫",
    ointab: "∮",
    sumab: "∑",
    prodab: "∏",
    coprodab: "∐",
  };
  const normalize = (s: string) =>
    s
      .replace(/[˙¨ˉ¯‾⃗^~\u0304\u0307\u0308]/gu, "")
      .replaceAll("\u2061", "")
      .normalize("NFKD")
      .replace(/\s+/gu, "");
  const pairs: Record<string, string> = {
    rbracelr: "()",
    binomab: "()",
    sbracelr: "[]",
    bracelr: "{}",
    abs: "\u2223\u2223",
  };
  const open: string[] = [];
  let operands = "";
  for (let i = 1; i < text.length - 1; i++) {
    const command = functions[i]?.eqfs_c;
    if (command) {
      const code = command.slice(1);
      if (text[i] === "\x19") open.push(code);
      operands +=
        code === "limab"
          ? "lim"
          : (pairs[code]?.[0] ?? commandGlyph[code] ?? "");
    } else if (text[i] === "\x1b") operands += pairs[open.pop()!]?.[1] ?? "";
    else if (text[i] === "\x1d" && open.at(-1) === "limab")
      operands += "\u2192";
    else if (text.charCodeAt(i) >= 32) operands += text[i];
  }
  let expected = source.documentElement.textContent ?? "";
  if (id === "GEN13") {
    // The empty operator + spacing run emitted by KaTeX \colon contains
    // this invisible separator immediately before the visible colon.
    expect(expected).toContain("\u2009\u2063:");
    expected = expected.replace("\u2009\u2063:", "\u2009:");
  }
  expect(normalize(operands)).toBe(normalize(expected));
  for (const [tag, command] of [
    ['mfrac:not([linethickness="0px"])', "\\frac"],
    ['mfrac[linethickness="0px"]', "\\binomab"],
    ["msqrt", "\\sqrt"],
    ["mroot", "\\rootof"],
  ]) {
    expect(names.filter((s) => s === command)).toHaveLength(
      source.querySelectorAll(tag).length,
    );
  }
  // Distinct mathematical alphabets cannot flatten to two identical tokens.
  const variants: Record<string, [string, string]> = {
    LIN22: ["\u{1d405}", "F"],
    LIN01: ["𝐱", "x"],
    LIN02: ["ℝ", "R"],
    LIN03: ["ℋ", "H"],
  };
  if (variants[id])
    for (const symbol of variants[id]) expect(text).toContain(symbol);
  if (id === "PHY01") {
    expect(text).toContain("ψ");
    expect(names.filter((name) => name === "\\partial")).toHaveLength(2);
  }
  if (id === "GEN01") {
    expect(text).not.toContain("X");
    expect(names.filter((name) => name === "\\subscript")).toHaveLength(3);
    expect(names.filter((name) => name === "\\text")).toHaveLength(4);
    expect(names).toContain("\\rightarrow");
  }
  if (id === "STA17") expect(text).toContain("\x19for\u00a0odd\u00a0\x1bn");
  if (id === "ORG20") expect(text).toBe("\x1a\x19(R)-2-butanol\x1b\x1e");
  if (id === "LIN19")
    expect(text).toContain("\x19rank\x1b(A)+\x19dim\x1b(\x19ker\x1bA)");
  if (id === "PCH05")
    expect(names).toEqual(["\\subscript", "\\text", "\\ln", "\\Omega"]);
  const literalRuns = functions.flatMap((f, i) => {
    if (f?.eqfs_c !== "\\text") return [];
    expect(text[i]).toBe("\x19");
    const literal = text.slice(i + 1, text.indexOf("\x1b", i + 1));
    expect(literal.trim()).not.toBe("");
    expect(literal).not.toMatch(/\p{Cc}/u);
    return [literal];
  });
  const chemistry: Record<string, string[]> = {
    GEN03: ["Fe"],
    GEN13: ["Ne"],
    GEN22: ["H", "O", "l", "H", "aq", "OH", "aq"],
    GEN23: ["C", "O", "CO", "g"],
    GEN24: ["Fe", "II", "Fe", "III", "e"],
    GEN25: ["mol", "L"],
    GEN26: ["Fe", "III"],
    GEN27: ["NaCl", "s", "Na", "aq", "Cl", "aq"],
  };
  if (chemistry[id]) expect(literalRuns).toEqual(chemistry[id]);
}

describe("Google Docs clipboard corpus", () => {
  it("covers eight disciplines with at least twenty-one distinct equations each", () => {
    expect(new Set(cases.map((row) => row.id)).size).toBe(cases.length);
    expect(new Set(cases.map((row) => row.tex)).size).toBe(cases.length);
    const domains = new Set(cases.map((row) => row.domain));
    expect(domains.size).toBe(8);
    for (const domain of domains)
      expect(
        cases.filter((row) => row.domain === domain).length,
      ).toBeGreaterThanOrEqual(21);
  });
  it.each(cases)("$id · $feature", async (row) => {
    const node = captured(row);
    const result = await copy(node);
    if (result.slice !== undefined) {
      inspect(result.slice, node.mathml!, row.id);
      if (live[row.id])
        references[row.id] = createHash("sha256")
          .update(JSON.stringify([row.tex, result.slice]))
          .digest("hex");
      outcomes.set(row.id, "Prepared");
    } else outcomes.set(row.id, "Unsupported locally (" + result.reason + ")");
  });
});

function validateReviews() {
  // Only allow dated, per-expression attestations. No free-form notes, account
  // details, document identifiers, or copied clipboard records in this file.
  for (const [id, review] of Object.entries(live)) {
    if (!review) throw Error("Missing review " + id);
    expect(outcomes.has(id)).toBe(true);
    expect(Object.keys(review).sort()).toEqual(
      [...checks, "date", "status"].sort(),
    );
    expect(review.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Object.keys(labels)).toContain(review.status);
    for (const key of checks) expect(typeof review[key]).toBe("boolean");
    if (review.status === "verified") {
      expect(outcomes.get(id)).toBe("Prepared");
      expect(checks.every((key) => review[key])).toBe(true);
    }
    if (review.status === "approximation") {
      expect(review.paste && review.native).toBe(true);
      expect(review.visual && review.match).toBe(false);
    }
    if (review.status === "unsupported") expect(review.native).toBe(false);
  }
}
function matrix() {
  const statuses = cases.map(
    ({ id }) =>
      live[id]?.status ??
      (outcomes.get(id) === "Prepared" ? "unverified" : "blocked"),
  );
  const prepared = [...outcomes.values()].filter(
    (value) => value === "Prepared",
  ).length;
  const lines = [
    "# Google Docs equation compatibility",
    "",
    "This report covers the Google Docs equation copy button. The separate whole-document Drive conversion path has its own checks.",
    "",
    "The [permanent corpus](../tests/fixtures/docs-equations.json) contains " +
      cases.length +
      " scientific expressions. Each local case renders KaTeX in a simulated response, compares the extracted expression with the hover target, then runs the extension copy handler against an in-memory clipboard. The test checks function boundaries, UTF-16 offsets, grouping, normalized operands and selected notation. It also checks that local rejection leaves the clipboard untouched.",
    "",
    "**Local results** — " +
      prepared +
      " payloads prepared and " +
      (cases.length - prepared) +
      " expressions rejected before writing. Local preparation does not establish Google Docs support.",
    "",
    "## Live review",
    "",
    "| Status | Cases | Evidence |",
    "| --- | ---: | --- |",
    "| Blocked before paste | " +
      statuses.filter((s) => s === "blocked").length +
      " | [Reasons and attempted alternatives](DOCS-REJECTIONS.md). |",
    ...Object.entries(labels).map(
      ([key, label]) =>
        "| " +
        label +
        " | " +
        statuses.filter((v) => v === key).length +
        " | " +
        {
          verified:
            "Normal paste, native recognition, correct visual rendering, editing and matching structured recopy passed.",
          approximation:
            "Native paste showed a notation or structured round-trip discrepancy.",
          unsupported: "Live native paste was unsuccessful.",
          unverified: "One or more live checks remain outstanding.",
        }[key] +
        " |",
    ),
    "",
    "Live checks include batch pastes into a disposable Doc with one native equation per line. Each result was visually checked and separately edited. The original and edited selections were compared per equation against the expected character stream and native functions. The packaged button is also checked separately on each case in Chromium.",
    "",
    "See [live observations and the packaged button probe](COMPATIBILITY.md#native-google-docs-clipboard) for the test procedure and limitations.",
    "",
    "Use an authorized disposable document. Render the referenced TeX in a response, hover over it, click Google Docs and paste with Ctrl+V. Check placement, characters, labels, spacing, scripts and font distinctions against the source. Confirm native equation editing by changing a component and undoing the edit. Recopy the equation and compare its structured functions and operands with the reference, including the edit before undo where applicable. A successful clipboard write or an equation object alone is insufficient.",
    "",
    "Record only anonymous results in the optional tests/fixtures/docs-live-review.json object keyed by case ID. The fields are date (YYYY-MM-DD), status (verified, approximation, unsupported or unverified) and six pass flags (paste, native, visual, edit, recopy, match). Clear affected reviews if the expression or encoding changes, then regenerate to remove the stale synthetic reference fingerprint before retesting. Keep private document URLs, identifiers and clipboard data out of the repository.",
    "",
    "After reviewing changes, regenerate from PowerShell with the commands below. The normal test run compares the report against current local behavior.",
    "",
    "~~~powershell",
    "$env:UPDATE_DOCS_MATRIX = '1'",
    "try { npm.cmd test -- tests/docs-corpus.test.ts } finally { Remove-Item Env:UPDATE_DOCS_MATRIX }",
    "~~~",
  ];
  let domain = "";
  const rows = rawCases.split("\n");
  for (const row of cases) {
    if (domain !== row.domain) {
      domain = row.domain;
      lines.push(
        "",
        "## " + domain,
        "",
        "| Case | Expression | Local conversion | Live review |",
        "| --- | --- | --- | --- |",
      );
    }
    const review = live[row.id];
    const local = outcomes
      .get(row.id)!
      .replaceAll("|", "\\|")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replace(/\s+/g, " ");
    lines.push(
      "| [" +
        row.id +
        "](../tests/fixtures/docs-equations.json#L" +
        (rows.findIndex((s) => s.includes('"' + row.id + '"')) + 1) +
        ") | " +
        row.feature +
        " | " +
        local +
        " | " +
        (review
          ? labels[review.status] +
            (review.status === "unverified" && review.match
              ? " (matched recopy, further review pending)"
              : "") +
            " · " +
            review.date
          : local === "Prepared"
            ? "Unverified"
            : "[Blocked](DOCS-REJECTIONS.md)") +
        " |",
    );
  }
  return lines.join("\n") + "\n";
}
afterAll(() => {
  if (outcomes.size !== cases.length) return;
  validateReviews();
  const prior: Record<string, string> = existsSync(referenceFile)
    ? JSON.parse(readFileSync(referenceFile, "utf8"))
    : {};
  for (const [id, hash] of Object.entries(prior))
    if (live[id])
      expect(references[id], "Review the changed expression " + id).toBe(hash);
  if (process.env.UPDATE_DOCS_MATRIX === "1")
    writeFileSync(referenceFile, JSON.stringify(references, null, 2) + "\n");
  expect(JSON.parse(readFileSync(referenceFile, "utf8"))).toEqual(references);
  const report = matrix();
  if (process.env.UPDATE_DOCS_MATRIX === "1") writeFileSync(output, report);
  expect(readFileSync(output, "utf8").replaceAll("\r\n", "\n")).toBe(report);
});
