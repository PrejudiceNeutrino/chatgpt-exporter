// Interactive regression helper. Only synthetic cases, no account access.
// --copy writes one native slice containing the specified equations on separate
// lines. --check and --edit compare a selection copied back from the test Doc.
// No document contents or foreign clipboard fields are logged or persisted.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { JSDOM } from "jsdom";
import { build } from "esbuild";
import katex from "katex";
import "katex/contrib/mhchem";
const { window } = new JSDOM();
globalThis.DOMParser = window.DOMParser;
const js = await build({
  entryPoints: ["src/docs-clipboard.ts"],
  bundle: true,
  format: "esm",
  write: false,
});
const { docsEquation, docsMime } = await import(
  "data:text/javascript;base64," +
    Buffer.from(js.outputFiles[0].contents).toString("base64")
);
const cases = JSON.parse(
  readFileSync("tests/fixtures/docs-equations.json", "utf8"),
);
const [mode, ...ids] = process.argv.slice(2);
assert.ok(["--copy", "--check", "--edit", "--local"].includes(mode));
assert.ok(
  ids.length > 0 && ids.length <= 30 && new Set(ids).size === ids.length,
);
const casesById = new Map(cases.map((x) => [x.id, x]));
const examples = ids.map((id) => {
  const entry = casesById.get(id);
  assert.ok(entry, id);
  const tex = entry.tex;
  const math = katex
    .renderToString(tex, { displayMode: true, output: "mathml" })
    .match(/<math[\s\S]*<\/math>/)[0];
  try {
    return JSON.parse(docsEquation(math));
  } catch (error) {
    throw Error(id + " cannot be prepared: " + error.message);
  }
});
const decode = (e) => JSON.parse(e.data).resolved;
const style = (r, key) => r.dsl_styleslices.find((s) => s.stsl_type === key);
const native = examples.map(decode);
const merged = structuredClone(native[0]);
merged.dsl_spacers = "";
const keys = ["equation", "equation_function"];
for (const key of keys) Object.assign(style(merged, key), { stsl_styles: [] });
for (const [i, r] of native.entries()) {
  if (i) merged.dsl_spacers += "\n";
  const start = merged.dsl_spacers.length;
  for (const key of keys) {
    const src = style(r, key),
      dst = style(merged, key);
    src.stsl_styles.forEach((value, index) => {
      if (value) dst.stsl_styles[start + index] = value;
    });
    if (dst.stsl_styles.length) {
      dst.stsl_trailingType = key;
      dst.stsl_trailing = dst.stsl_styles.at(-1);
    }
  }
  merged.dsl_spacers += r.dsl_spacers;
}
const data = JSON.stringify({
  ...examples[0],
  data: JSON.stringify({ resolved: merged, autotext_content: {} }),
});
function segments(r) {
  const commands = style(r, "equation_function").stsl_styles;
  const equations = style(r, "equation").stsl_styles;
  return [...r.dsl_spacers.matchAll(/\x1a[^\x1a\x1e]*\x1e/g)].map((m) => ({
    text: m[0],
    native: !!equations[m.index],
    func: commands
      .slice(m.index, m.index + m[0].length)
      .flatMap((x, i) => (x?.eqfs_c ? [[i, x.eqfs_c]] : [])),
  }));
}
const ref = native.flatMap(segments);
assert.equal(ref.length, ids.length);
assert.deepEqual(segments(merged), ref);
if (mode === "--local") {
  console.log("Validated", ref.length);
  process.exit(0);
}
const browser = await chromium.launch({
  channel: "chromium",
  headless: false,
  args: [
    "--disable-background-networking",
    "--host-resolver-rules=MAP * ~NOTFOUND",
  ],
});
try {
  const page = await browser.newPage();
  await page.route("**/*", (r) => r.abort());
  await page.setContent("<button>Test equations</button>");
  await page.evaluate(
    ({ data, docsMime }) => {
      document.querySelector("button").onclick = () => {
        document.addEventListener(
          "copy",
          (e) => {
            e.preventDefault();
            e.clipboardData.clearData();
            e.clipboardData.setData(docsMime, data);
            globalThis.ok = e.clipboardData.getData(docsMime) === data;
          },
          { once: true },
        );
        document.execCommand("copy");
      };
      window.addEventListener("paste", (e) => {
        e.preventDefault();
        const raw = e.clipboardData.getData(docsMime);
        if (!raw || raw.length > 4_000_000) return;
        const r = JSON.parse(JSON.parse(raw).data).resolved;
        // Only accept the expected number of equation-only paragraphs.
        if (!/^(?:\x1a[^\x1a\x1e\n]*\x1e\n*)+$/.test(r.dsl_spacers)) return;
        globalThis.eqs = {
          dsl_spacers: r.dsl_spacers,
          dsl_styleslices: r.dsl_styleslices
            .filter((s) =>
              ["equation", "equation_function"].includes(s.stsl_type),
            )
            .map((s) => ({
              stsl_type: s.stsl_type,
              stsl_styles: s.stsl_styles.map((value) =>
                value ? { eqfs_c: value.eqfs_c } : null,
              ),
            })),
        };
      });
    },
    { data, docsMime },
  );
  if (mode === "--copy") {
    await page.locator("button").click();
    assert.ok(await page.evaluate(() => globalThis.ok));
    console.log("Prepared", ids.join(" "));
  } else {
    await page.keyboard.press("Control+v");
    const rec = await page.evaluate(() => globalThis.eqs);
    assert.ok(rec, "No native data");
    const observed = segments(rec);
    console.log("Selected equations:", observed.length);
    assert.equal(
      observed.length,
      ref.length,
      "Select exactly the prepared equations",
    );
    const selected = observed;
    let ok = 0;
    for (const [i, x] of ref.entries()) {
      const got = selected[i];
      const edits = mode === "--edit";
      const match =
        got &&
        got.native &&
        Array.from({ length: edits ? x.text.length : 1 }, (_, p) => p).some(
          (p) => {
            if (edits && p === 0) return false;
            const str = edits
              ? x.text.slice(0, p) + "t" + x.text.slice(p)
              : x.text;
            return (
              got.text === str &&
              JSON.stringify(got.func) ===
                JSON.stringify(
                  x.func.map(([idx, n]) => [
                    edits && idx >= p ? idx + 1 : idx,
                    n,
                  ]),
                )
            );
          },
        );
      if (match) ok++;
      else
        console.log(
          ids[i],
          "mismatch",
          got?.native,
          got?.text === x.text ? "unchanged" : got?.text.length,
          got?.func.length,
        );
    }
    console.log(mode, ok, "of", ids.length);
    if (ok !== ids.length) process.exitCode = 1;
  }
} finally {
  await browser.close();
}
