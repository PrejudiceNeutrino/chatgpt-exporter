// Interactive, local-only probe. No credentials, Doc URLs or clipboard dumps.
import { chromium } from "playwright";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import katex from "katex";
import "katex/contrib/mhchem";
const rows = JSON.parse(
  readFileSync("tests/fixtures/docs-equations.json", "utf8"),
);
const ids = process.argv.slice(2);
const offline = ids.length === 1 && ids[0] === "--offline";
if (offline) ids.splice(0, 1, ...rows.map((x) => x.id));
const matrix = offline ? readFileSync("docs/DOCS-EQUATIONS.md", "utf8") : "";
const edited = ids[0] === "--edited";
const recopy = edited || ids[0] === "--recopy";
if (recopy) ids.shift();
const selected = ids.map((id) => {
  const row = rows.find((x) => x.id === id);
  assert.ok(row, id);
  return row;
});
if (!offline) assert.equal(selected.length, 1, "Pass exactly one corpus ID");
const extension = resolve("dist");
const mime = "application/x-vnd.google-docs-document-slice-clip+wrapped";
const browser = await chromium.launchPersistentContext("", {
  headless: offline,
  channel: "chromium",
  args: [
    "--disable-extensions-except=" + extension,
    "--load-extension=" + extension,
  ],
});
try {
  const page = await browser.newPage();
  const css = readFileSync(
    "node_modules/katex/dist/katex.min.css",
    "utf8",
  ).replaceAll("url(fonts/", "url(/fonts/");
  await browser.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.hostname !== "chatgpt.com") return route.abort();
    if (/^\/fonts\/KaTeX_[\w-]+\.woff2$/.test(u.pathname))
      return route.fulfill({ path: "node_modules/katex/dist" + u.pathname });
    if (u.pathname !== "/c/test") return route.abort();
    return route.fulfill({
      contentType: "text/html",
      body:
        '<!doctype html><meta charset="utf-8"><style>' +
        css +
        "main{max-width:730px;margin:100px auto}</style><main>" +
        selected
          .map(
            (x) =>
              '<article data-turn="assistant"><p>' +
              x.feature +
              '</p><div class="markdown">' +
              katex.renderToString(x.tex, { displayMode: true }) +
              "</div></article>",
          )
          .join("") +
        "</main>",
    });
  });
  const dev = await browser.newCDPSession(page);
  const contexts = [];
  dev.on("Runtime.executionContextCreated", ({ context }) =>
    contexts.push(context),
  );
  await dev.send("Runtime.enable");
  await page.goto("https://chatgpt.com/c/test");
  await page.locator(".single").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  const { root } = await dev.send("DOM.getDocument", {
    depth: -1,
    pierce: true,
  });
  const closed = (node) =>
    node.shadowRootType === "closed" &&
    node.children?.some((n) => n.nodeName === "STYLE")
      ? node
      : (node.children?.map(closed).find(Boolean) ??
        node.shadowRoots?.map(closed).find(Boolean));
  const shadow = closed(root);
  assert.ok(shadow, "No ChatGPT Exporter toolbar");
  const { object } = await dev.send("DOM.resolveNode", {
    nodeId: shadow.nodeId,
  });
  async function query(fn, ...args) {
    const { result, exceptionDetails } = await dev.send(
      "Runtime.callFunctionOn",
      {
        objectId: object.objectId,
        functionDeclaration: fn.toString(),
        arguments: args.map((value) => ({ value })),
        returnByValue: true,
      },
    );
    assert.ok(!exceptionDetails, exceptionDetails?.exception?.description);
    return result.value;
  }
  async function click(selector) {
    const point = await query(function (s) {
      const el = this.querySelector(s);
      if (!el) return;
      el.scrollIntoView({ block: "nearest" });
      const r = el.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    }, selector);
    assert.ok(point, selector);
    await page.mouse.click(...point);
    await page.waitForTimeout(130);
  }

  await page.evaluate((mime) => {
    window.addEventListener(
      "paste",
      (e) => {
        e.preventDefault();
        const raw = e.clipboardData.getData(mime);
        if (!raw) return;
        const r = JSON.parse(JSON.parse(raw).data).resolved;
        const parts = r.dsl_styleslices.find(
          (s) => s.stsl_type === "equation_function",
        ).stsl_styles;
        const expected = document.body.dataset.expected;
        globalThis.summary = {
          editedAt:
            expected === undefined
              ? []
              : Array.from(
                  { length: r.dsl_spacers.length },
                  (_, i) => i,
                ).filter(
                  (i) =>
                    i > 0 &&
                    i < expected.length &&
                    r.dsl_spacers[i] === "t" &&
                    r.dsl_spacers.slice(0, i) + r.dsl_spacers.slice(i + 1) ===
                      expected,
                ),
          textMatches:
            expected === undefined ? undefined : expected === r.dsl_spacers,
          functions: parts.flatMap((p, i) =>
            p?.eqfs_c ? [[i, p.eqfs_c]] : [],
          ),
          length: r.dsl_spacers.length,
          objects: r.dsl_styleslices
            .find((s) => s.stsl_type === "equation")
            .stsl_styles.filter(Boolean).length,
        };
      },
      true,
    );
  }, mime);
  if (recopy || offline) {
    const scope = contexts.find(
      (c) =>
        c.origin.startsWith("chrome-extension://") ||
        c.name === "ChatGPT Exporter",
    );
    assert.ok(scope);
    const intercept = await dev.send("Runtime.evaluate", {
      contextId: scope.id,
      expression: `document.execCommand=()=>{
const clipboardData=new DataTransfer();
document.dispatchEvent(new ClipboardEvent("copy",{bubbles:true,cancelable:true,clipboardData}));
const r=JSON.parse(JSON.parse(clipboardData.getData("${mime}")).data).resolved;
document.body.dataset.expected=r.dsl_spacers;
document.body.dataset.codes=JSON.stringify(r.dsl_styleslices.find(s=>s.stsl_type==="equation_function").stsl_styles.flatMap((p,i)=>p?.eqfs_c?[[i,p.eqfs_c]]:[]));
return true;
}`,
    });
    assert.ok(
      !intercept.exceptionDetails,
      "Could not intercept the clipboard in the test page",
    );
  }
  for (const [i, row] of selected.entries()) {
    const formula = page.locator("article").nth(i).locator(".katex").first();
    if (offline) {
      await page.evaluate(() => {
        delete document.body.dataset.expected;
        delete document.body.dataset.codes;
      });
      await formula.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.mouse.move(2, 2);
      await page.waitForTimeout(40);
    }
    let shown = false;
    for (let retry = 0; retry < 4 && !shown; retry++) {
      await page.mouse.move(2, 2);
      await formula.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(70);
      await formula.hover();
      await page.waitForTimeout(160);
      shown = await query(function () {
        return !!this.querySelector('[data-copy="docs"]');
      });
    }
    if (!shown)
      throw Error(
        row.id +
          " did not show the docs button. Hit " +
          (await formula.evaluate((el) => {
            const b = el.getBoundingClientRect();
            const hit = document.elementFromPoint(
              b.left + b.width / 2,
              b.top + b.height / 2,
            );
            return JSON.stringify([
              b,
              hit?.tagName,
              hit?.className?.toString(),
              !!hit?.closest(".katex-display"),
            ]);
          })),
      );
    await click('[data-copy="docs"]');
    const status = await query(function () {
      return this.querySelector(".copy [role=alert]")?.textContent;
    });
    if (offline) {
      const expected = matrix
        .split("\n")
        .find((line) => line.startsWith("| [" + row.id + "]"));
      assert.ok(expected, row.id);
      const prepared = expected.includes("| Prepared |");
      assert.equal(!status, prepared, row.id + " " + status);
      assert.equal(
        await page.evaluate(() => !!document.body.dataset.expected),
        prepared,
        row.id,
      );
      continue;
    }
    if (status) throw Error(row.id + " " + status);
  }
  if (offline)
    console.log("Packaged G button outcomes matched", selected.length, "cases");
  else {
    await page.keyboard.press("Control+v");
    const summary = await page.evaluate(() => globalThis.summary);
    assert.ok(summary?.objects, "No native equation records");
    if (recopy) {
      const expected = await page.evaluate(() =>
        JSON.parse(document.body.dataset.codes),
      );
      if (edited) {
        assert.ok(
          summary.editedAt.some(
            (at) =>
              JSON.stringify(
                expected.map(([i, code]) => [i >= at ? i + 1 : i, code]),
              ) === JSON.stringify(summary.functions),
          ),
          "Expected a single t inserted inside the native equation",
        );
        console.log("Confirmed native component edit", ids[0]);
      } else {
        assert.ok(
          JSON.stringify(summary.functions) === JSON.stringify(expected),
          "Native functions or offsets differ",
        );
        assert.equal(
          summary.textMatches,
          true,
          "Equation character stream differs",
        );
        console.log("Native function offsets and equation text match", ids[0]);
      }
    } else console.log(ids[0], "native clipboard ready");
  }
} finally {
  await browser.close();
}
