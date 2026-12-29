// Exercise the installed MV3 build against an intercepted, entirely synthetic page.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { unzipSync, strFromU8 } from "fflate";
import katex from "katex";
const fixture = readFileSync("tests/fixtures/science.html", "utf8");
const extension = resolve("dist");
mkdirSync("artifacts", { recursive: true });
mkdirSync("samples", { recursive: true });
const browser = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  executablePath: process.env.CHROME,
  viewport: { width: 1360, height: 920 },
  args: [
    "--disable-extensions-except=" + extension,
    "--load-extension=" + extension,
  ],
});
browser.setDefaultTimeout(8000);
const errors = [];
browser.on("page", (p) =>
  p.on("pageerror", (error) => errors.push(error.message)),
);
const page = await browser.newPage();
const catalase = String.raw`2H_2O_2 \xrightarrow{\text{catalase}} 2H_2O + O_2`;
const formula = katex.renderToString(catalase, { displayMode: true });
const css = readFileSync(
  "node_modules/katex/dist/katex.min.css",
  "utf8",
).replaceAll("url(fonts/", "url(/fonts/");
const layout =
  "<style>" +
  css +
  " body {background:#151517;color:white;font:17px/1.5 Segoe UI}main{max-width:750px;margin:30px auto}article{margin:40px 0} a{color:#88bfff} [data-message-author-role=user]{color:#aaa}</style>";
let editor;
const requests = [];
let remoteLoads = 0;
try {
  await browser.route("https://**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "chatgpt.com" && url.pathname === "/c/test")
      return route.fulfill({
        contentType: "text/html",
        body: fixture
          .replace(
            "</pre></div></div>",
            "</pre></div></div><div class=clip style=width:150px;overflow:hidden><div class=actions style=display:inline-flex><button data-testid=copy-turn-action-button>Copy</button><button>Share</button></div></div>",
          )
          .replace(
            'data-message-author-role="assistant" data-message-id="a2"',
            'data-turn="assistant" data-message-id="a2"',
          )
          .replace("<main>", layout + "<main>")
          .replace(
            "<h2>Calculus",
            "<h2>Catalase reaction</h2>" + formula + "<h2>Calculus",
          ),
      });
    if (
      url.hostname === "chatgpt.com" &&
      /^\/fonts\/KaTeX_[\w-]+\.woff2$/.test(url.pathname)
    )
      return route.fulfill({ path: "node_modules/katex/dist" + url.pathname });
    if (url.href === "https://image.example/sample.png") {
      remoteLoads++;
      return route.fulfill({
        path: "tests/fixtures/catalase.png",
        contentType: "image/png",
      });
    }
    requests.push(url.href);
    return route.abort();
  });
  const dev = await browser.newCDPSession(page);
  const contexts = [];
  dev.on("Runtime.executionContextCreated", ({ context }) =>
    contexts.push(context),
  );
  await dev.send("Runtime.enable");
  await page.goto("https://chatgpt.com/c/test");
  await page.locator(".single").first().waitFor();
  assert.equal(await page.locator(".single").count(), 2);
  // Inspect our closed toolbar via Chromium's accessibility/test protocol.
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
  const toolbarSize = () =>
    query(function () {
      const bar = this.querySelector(".dock");
      return bar && [bar.offsetWidth, bar.offsetHeight];
    });
  // Response icons can mount before the toolbar finishes loading preferences.
  const deadline = Date.now() + 4000;
  while (!(await toolbarSize()) && Date.now() < deadline)
    await page.waitForTimeout(50);
  assert.deepEqual(await toolbarSize(), [179, 36]);
  await page.screenshot({ path: "artifacts/toolbar.png" });
  const scope = contexts.find(
    (c) =>
      c.origin.startsWith("chrome-extension://") ||
      c.name === "ChatGPT Exporter",
  );
  assert.ok(scope, JSON.stringify(contexts.map((c) => c.name)));
  const evaluate = async (expression) =>
    (
      await dev.send("Runtime.evaluate", {
        contextId: scope.id,
        expression,
        returnByValue: true,
        awaitPromise: true,
      })
    ).result.value;
  // Intercept the final Clipboard API boundary to avoid changing a person's clipboard.
  await evaluate(
    `Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>{globalThis.copyText=text},write:async items=>{const blob=await items[0].getType("image/png");globalThis.copyImage=await new Promise(resolve=>{let r=new FileReader();r.onload=()=>resolve(r.result);r.readAsDataURL(blob)})}}})`,
  );
  assert.equal(
    await query(function () {
      return !!this.querySelector(".copy");
    }),
    false,
  );
  await page.locator(".katex-display .katex").first().hover();
  await page.waitForTimeout(160);
  const hoverBar = await query(function () {
    const box = this.querySelector(".copy").getBoundingClientRect();
    return { left: box.left, y: box.top + box.height / 2 };
  });
  const inkRight = await page
    .locator(".katex-display .katex")
    .first()
    .evaluate((el) =>
      Math.max(
        ...Array.from(
          el.querySelectorAll(".katex-html > :is(.base,.katex-base)"),
          (b) => b.getBoundingClientRect().right,
        ),
      ),
    );
  assert.ok(Math.abs(hoverBar.left - inkRight - 12) < 1);
  await page.mouse.move(hoverBar.left - 6, hoverBar.y);
  await page.waitForTimeout(350);
  assert.ok(
    await query(function () {
      return !!this.querySelector(".copy");
    }),
  );
  await page.screenshot({ path: "artifacts/hover.png" });
  await click('[data-copy="word"]');
  assert.match(
    await evaluate("globalThis.copyText"),
    /^<math xmlns="http:\/\/www.w3.org\/1998\/Math\/MathML"/,
  );
  await click('[data-copy="latex"]');
  assert.equal(await evaluate("globalThis.copyText"), catalase);
  await click(".gear");
  await page.screenshot({ path: "artifacts/settings.png" });
  await click(".settings select");
  assert.equal(
    await query(function () {
      return !!this.querySelector(".settings select:open");
    }),
    true,
  );
  await page.screenshot({ path: "artifacts/dropdown.png" });
  await page.keyboard.press("Escape");
  assert.equal(
    await query(function () {
      return !!this.querySelector(".settings select:not(:open)");
    }),
    true,
  );
  await click(".settings details:last-child summary");
  const panelPosition = () =>
    query(function () {
      const panel = this.querySelector(".pop");
      const rect = panel.getBoundingClientRect();
      return [rect.x, rect.y, panel.scrollTop];
    });
  await query(function () {
    this.querySelector(".pop").scrollTop = 10000;
  });
  const beforeToggle = await panelPosition();
  const toggleDocs = ".settings details:last-child input[type=checkbox]";
  await click(toggleDocs);
  assert.deepEqual(await panelPosition(), beforeToggle);
  await click(toggleDocs);
  await query(function () {
    let input = this.querySelector(".settings details:last-child select");
    input.value = "image";
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForTimeout(180);
  await click(".gear");
  await page.locator(".katex-display .katex").first().hover();
  await page.waitForTimeout(150);
  await click('[data-copy="image"]');
  for (let i = 0; i < 30 && !(await evaluate("!!globalThis.copyImage")); i++)
    await page.waitForTimeout(100);
  const png = await evaluate("globalThis.copyImage");
  assert.ok(
    png,
    await query(function () {
      return this.querySelector(".copy")?.textContent;
    }),
  );
  writeFileSync(
    "artifacts/catalase.png",
    Buffer.from(png.split(",")[1], "base64"),
  );
  const baseline =
    "data:image/png;base64," +
    readFileSync("tests/fixtures/catalase.png").toString("base64");
  const difference = await page.evaluate(
    async (urls) => {
      const images = await Promise.all(
        urls.map(async (src) => {
          const im = new Image();
          im.src = src;
          await im.decode();
          return im;
        }),
      );
      const canvas = document.createElement("canvas");
      canvas.width = images[0].width;
      canvas.height = images[0].height;
      const ctx = canvas.getContext("2d");
      const [a, b] = images.map((im) => {
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      });
      return a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;
    },
    [baseline, png],
  );
  assert.ok(
    difference < 5,
    "Catalase clipboard visual regression: " + difference,
  );
  // Intercept the copy event before it reaches the system clipboard.
  await evaluate(`document.execCommand = command => {
    if(command !== "copy") return false;
    const clipboardData = new DataTransfer();
    document.dispatchEvent(new ClipboardEvent("copy",{bubbles:true,cancelable:true,clipboardData}));
    globalThis.slice = clipboardData.getData("application/x-vnd.google-docs-document-slice-clip+wrapped");
    return !!globalThis.slice;
  }`);
  await page.evaluate(
    (html) => {
      const test = document.createElement("article");
      test.id = "probe";
      test.innerHTML = html;
      document.body.prepend(test);
    },
    katex.renderToString(String.raw`\frac{1}{\sqrt{x^2}}`, {
      displayMode: true,
    }),
  );
  await page.locator("#probe .katex").hover();
  await page.waitForTimeout(120);
  await click('[data-copy="docs"]');
  const slice = JSON.parse(
    JSON.parse(await evaluate("globalThis.slice")).data,
  ).resolved;
  assert.deepEqual(
    slice.dsl_styleslices
      .find((x) => x.stsl_type === "equation_function")
      .stsl_styles.filter(Boolean)
      .map((x) => x.eqfs_c),
    ["\\frac", "\\sqrt", "\\superscript"],
  );
  await page.locator("#probe").evaluate((el) => el.remove());
  console.log("Hover clipboard payloads OK");
  const open = async (action) => {
    const [tab] = await Promise.all([browser.waitForEvent("page"), action()]);
    editor = tab;
    await tab.locator(".paper").waitFor();
    return tab;
  };
  const buttons = page.locator(
    "[data-message-id=a1] [data-exporter-response] .single button",
  );
  assert.equal(await buttons.count(), 3);
  for (const button of await buttons.all())
    await button.click({ trial: true, timeout: 3000 });
  const controls = await page.locator(".actions").boundingBox();
  const icons = await buttons.first().boundingBox();
  assert.ok(icons.y + icons.height <= controls.y && controls.y - icons.y < 50);
  const edge = await page
    .locator("[data-message-id=a1] [data-exporter-response] .single")
    .evaluate(
      (el) =>
        el.getBoundingClientRect().right -
        document.querySelector('[data-message-id="a1"]').getBoundingClientRect()
          .right,
    );
  assert.ok(
    Math.abs(edge) < 2,
    "Response icons should align to the answer column",
  );
  await page.locator("[data-message-id=a2]").evaluate((el) => {
    const button = document.createElement("button");
    const img = new Image();
    img.id = "clickable-visual";
    img.alt = "Clickable visual";
    img.src =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    button.append(img);
    el.prepend(button);
  });
  for (const d of ["Word", "PDF"]) {
    const tab = await open(() =>
      page
        .locator('[data-exporter-response="2"]')
        .getByRole("button", { name: "Export this response to " + d })
        .last()
        .click(),
    );
    assert.match(await tab.locator(".paper").innerText(), /Linear algebra/);
    assert.doesNotMatch(await tab.locator(".paper").innerText(), /Calculus/);
    assert.equal(await tab.locator(".tabs [aria-pressed=true]").innerText(), d);
    if (d === "PDF") {
      await page.emulateMedia({ media: "print" });
      await evaluate(
        `window.print=()=>{globalThis.printed=document.body.innerText;globalThis.visibleImage=document.querySelector("#clickable-visual").getBoundingClientRect().width}`,
      );
      await tab.getByText("Original chat layout").click();
      await tab.getByText("Print original reply").click();
      await page.waitForTimeout(350);
      const printed = await evaluate("globalThis.printed");
      assert.match(printed, /Linear algebra/);
      assert.ok(await evaluate("globalThis.visibleImage"));
      assert.doesNotMatch(
        printed,
        /Calculus|Compare models|Derive the integral/,
      );
      await page.emulateMedia({ media: "screen" });
    }
    await tab.close();
    await page.bringToFront();
  }
  await page
    .locator("#clickable-visual")
    .evaluate((img) => img.parentElement.remove());
  const first = await open(() =>
    page
      .locator('[data-exporter-response="1"]')
      .getByRole("button", { name: "Export this response to Google Docs" })
      .click(),
  );
  assert.match(await first.locator(".paper").innerText(), /Calculus/);
  assert.doesNotMatch(
    await first.locator(".paper").innerText(),
    /Derive the integral|Linear algebra/,
  );
  if (!(await first.evaluate(() => chrome.runtime.getManifest().oauth2)))
    assert.ok(await first.getByText(/Google setup required/).isVisible());
  await first.screenshot({ path: "artifacts/editor.png" });
  await first.getByText("Include matching prompts").click();
  await first.getByText("Select all").click();
  await first
    .locator(".paper")
    .getByText(/Compare models/)
    .waitFor();
  assert.match(await first.locator(".paper").innerText(), /Compare models/);
  await first.getByText("Clear", { exact: true }).click();
  assert.equal(await first.locator(".paper").count(), 0);
  await first.close();
  await page.bringToFront();
  await page.evaluate(() => {
    const second = document.querySelector('[data-turn="assistant"]');
    second.removeAttribute("data-turn");
    second.removeAttribute("data-message-id");
    second.querySelector(".markdown").removeAttribute("class");
    second.before(document.querySelector('[data-message-id="q2"]'));
    const actions = document.createElement("div");
    actions.className = "alternate-actions";
    actions.innerHTML =
      '<button aria-label="Copy answer"></button><button aria-label="Good response"></button><button aria-label="Share"></button>';
    second.after(actions);
  });
  const alternate = page.locator(
    "article:has(.alternate-actions) [data-exporter-response] .single",
  );
  await alternate.waitFor();
  const answer = await open(() => alternate.locator("button").nth(1).click());
  assert.match(
    await answer.locator(".pair").last().innerText(),
    /Compare models/,
  );
  assert.equal(
    await answer
      .locator(".choices")
      .evaluate((el) => el.scrollWidth === el.clientWidth),
    true,
  );
  const [singleFile] = await Promise.all([
    answer.waitForEvent("download"),
    answer.getByText("Download Word").click(),
  ]);
  const singleXml = strFromU8(
    unzipSync(readFileSync(await singleFile.path()))["word/document.xml"],
  );
  assert.match(singleXml, /Linear algebra/);
  assert.doesNotMatch(singleXml, /Compare models|Calculus/);
  await answer.getByText("Include matching prompts").click();
  assert.match(await answer.locator(".paper").innerText(), /Compare models/);
  await answer.close();
  await page.bringToFront();
  const picker = await open(() => click('[aria-label="Choose responses"]'));
  assert.equal(
    await picker.locator("details.scope[open] .choices input").count(),
    2,
  );
  await picker.locator(".choices input").first().uncheck();
  assert.match(await picker.locator(".paper").innerText(), /Linear algebra/);
  assert.doesNotMatch(await picker.locator(".paper").innerText(), /Calculus/);
  await picker.close();
  await page.bringToFront();
  await page.evaluate(() => {
    const r = document.createRange();
    r.selectNodeContents(document.querySelector("strong"));
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(r);
  });
  const part = await open(() => click('[aria-label="Word"]'));
  assert.equal(
    (await part.locator(".paper section").innerText()).trim(),
    "integration",
  );
  await part.close();
  await page.bringToFront();
  await page.evaluate(() => getSelection().removeAllRanges());
  const full = await open(() => click('[aria-label="PDF"]'));
  await full
    .locator(".paper img")
    .first()
    .evaluate((img) => img.decode());
  await full.evaluate(() => document.fonts.ready);
  assert.equal(await full.locator(".paper .katex").count(), 10);
  assert.equal(await full.locator(".paper .prompt").count(), 2);
  await full.evaluate(() => {
    window.print = () => {
      window.printCalled = true;
    };
  });
  await full.getByText("Print / Save as PDF").click();
  await full.waitForFunction(() => window.printCalled);
  const pdf = await full.pdf({
    path: "samples/science.pdf",
    preferCSSPageSize: true,
    printBackground: true,
  });
  const doc = await PDFDocument.load(pdf);
  assert.equal(
    await full.locator(".paper .page-sheet").count(),
    doc.getPageCount(),
  );
  assert.ok(doc.getPageCount() >= 2);
  assert.ok(Math.abs(doc.getPage(0).getWidth() - 595) < 2);
  assert.ok(
    !pdf.toString("latin1").includes("/Subtype /Image"),
    "Expected vector illustration",
  );
  await full.getByText("Include equation source appendix").click();
  assert.match(await full.locator(".paper").innerText(), /Equation sources/);
  assert.ok((await full.locator(".paper").innerText()).includes(catalase));
  const [sources] = await Promise.all([
    full.waitForEvent("download"),
    full.getByText("Save equation sources (10)").click(),
  ]);
  assert.ok(readFileSync(await sources.path(), "utf8").includes(catalase));
  await full.getByRole("button", { name: "Word", exact: true }).click();
  const [file] = await Promise.all([
    full.waitForEvent("download"),
    full.getByText("Download Word").click(),
  ]);
  await file.saveAs("samples/science.docx");
  const parts = unzipSync(readFileSync("samples/science.docx"));
  const xml = strFromU8(parts["word/document.xml"]);
  assert.equal(xml.match(/<m:oMath>/g)?.length, 10);
  assert.ok(
    xml.includes("<m:m>") && xml.includes("<m:f>") && xml.includes("<m:rad>"),
  );
  const retained = strFromU8(parts["customXml/item1.xml"]);
  assert.ok(
    retained.includes("&lt;svg") &&
      retained.includes("M20 120Q60 10 185 20L380 20"),
  );
  assert.ok(
    xml.includes("svgBlip") &&
      Object.keys(parts).some((s) => s.endsWith(".svg")),
  );
  const drawing = Object.keys(parts).find((s) => s.endsWith(".png"));
  assert.ok(drawing);
  assert.equal(Buffer.from(parts[drawing]).readUInt32BE(16), 1200);
  assert.ok(strFromU8(parts["customXml/item1.xml"]).includes(catalase));
  await full.getByText("Page layout", { exact: true }).click();
  await full.getByText("Landscape", { exact: true }).click();
  const landscape = await PDFDocument.load(
    await full.pdf({ preferCSSPageSize: true }),
  );
  assert.ok(landscape.getPage(0).getWidth() > 800);
  await full.getByText("Typography", { exact: true }).click();
  await full.getByLabel("Font family").selectOption("Georgia");
  await full.waitForFunction(() =>
    getComputedStyle(document.querySelector(".paper")).fontFamily.includes(
      "Georgia",
    ),
  );
  await full.getByText("Manage preset").click();
  const [preset] = await Promise.all([
    full.waitForEvent("download"),
    full.getByText("Export formatting").click(),
  ]);
  await preset.saveAs("artifacts/preset.json");
  await full.getByText("Reset this preset").click();
  await full.locator("input[type=file]").setInputFiles("artifacts/preset.json");
  await full.getByText("Formatting imported.").waitFor();
  const sample = await browser.newPage();
  await sample.goto(full.url() + "#sample");
  await sample.waitForFunction(
    () =>
      document.querySelector(".paper") &&
      getComputedStyle(document.querySelector(".paper")).fontFamily.includes(
        "Georgia",
      ),
  );
  assert.ok(await sample.getByText("Landscape", { exact: true }).count());
  await page.bringToFront();
  await page.evaluate(() => {
    document.querySelector("main").innerHTML = `<article data-turn="assistant">
    <div style="background:#333;border-radius:20px;padding:12px"><div>Plain text<button>Copy</button></div><pre><code>application/x-vnd.google-docs-document-slice-clip+wrapped</code></pre></div>
    <a href="https://image.example"><img width="14" height="14" alt="" src="https://image.example/sample.png">Example</a>
    <img width="400" alt="External illustration" src="https://image.example/sample.png"></article>`;
  });
  await page
    .locator('img[alt="External illustration"]')
    .evaluate((img) => img.decode());
  const linked = await open(() =>
    page.locator('article .single button[aria-label$="PDF"]').click(),
  );
  const code = linked.locator(".paper pre");
  await code.waitFor();
  assert.equal(await code.getAttribute("data-language"), "Plain text");
  assert.doesNotMatch(
    await linked.locator(".paper").innerText(),
    /img unavailable/,
  );
  const initialLoads = remoteLoads;
  await linked.getByText("Load linked images (1)").click();
  await linked
    .locator(".paper .pdf-linked-image")
    .evaluate((img) => img.decode());
  assert.ok(remoteLoads > initialLoads);
  assert.doesNotMatch(
    await linked.locator(".paper").innerText(),
    /unavailable/,
  );
  await linked.pdf({
    path: "artifacts/code-and-image.pdf",
    preferCSSPageSize: true,
    printBackground: true,
  });
  await linked.close();
  await page.bringToFront();
  // An unmarked answer with an embedded control group and a clipped native strip.
  await page.evaluate(() => {
    document.querySelector("main").innerHTML = `
      <article><div class="answer"><div><button aria-label="Copy image">Copy</button><button>Save</button></div>
      <p>Answer with a media card</p><p>Final paragraph</p></div>
      <section style="height:32px;width:150px;overflow:hidden"><button aria-label="Copy response">Copy</button><button>Share</button></section></article>`;
  });
  const footer = page.locator(".answer .single");
  await footer.waitFor();
  await page
    .locator(".answer [data-exporter-response]")
    .evaluate((el) => el.remove());
  await footer.waitFor();
  const lastLine = await page.getByText("Final paragraph").boundingBox();
  const strip = await page.locator("article section").boundingBox();
  const bar = await footer.boundingBox();
  assert.ok(
    bar.y >= lastLine.y + lastLine.height && bar.y + bar.height <= strip.y,
  );
  assert.equal(await page.locator(".single button").count(), 3);
  await page
    .locator("article")
    .screenshot({ path: "artifacts/response-footer.png" });
  const recovered = await open(() =>
    footer
      .getByRole("button", { name: "Export this response to Word" })
      .click(),
  );
  assert.match(
    await recovered.locator(".paper").innerText(),
    /Final paragraph/,
  );
  await recovered.close();
  await page.bringToFront();
  await page.evaluate(() => {
    document.querySelector("main").innerHTML = `
      <article><div data-message-author-role="assistant" style="height:48px;overflow:hidden">
        <p style="margin:0;height:48px">Clipped reply</p>
      </div><div><button aria-label="Copy response">Copy</button><button>Share</button></div></article>`;
  });
  const escaped = page.locator("body > [data-exporter-response] .single");
  await escaped.waitFor({ timeout: 5000 });
  assert.equal(await escaped.locator("button").count(), 3);
  const clipped = await open(() =>
    escaped
      .getByRole("button", { name: "Export this response to Word" })
      .click(),
  );
  assert.match(await clipped.locator(".paper").innerText(), /Clipped reply/);
  await clipped.close();
  await page.bringToFront();
  // The last turn can finish by changing visibility without adding a node.
  await page.evaluate(() => {
    document.querySelector("main").innerHTML = `
    <article data-turn="assistant"><p>Older reply</p></article>
    <article data-turn="user">Latest question</article>
    <article aria-hidden="true"><div data-message-author-role="assistant"><p>Newest reply</p></div>
    <div><button aria-label="Copy response">Copy</button><button>Share</button></div></article>`;
  });
  await page.locator('main [data-exporter-response="1"]').waitFor();
  await page.waitForTimeout(450);
  await page
    .locator("article:last-child")
    .evaluate((el) => el.removeAttribute("aria-hidden"));
  const latest = page.locator('[data-exporter-response="2"]');
  await latest.waitFor();
  assert.equal(await latest.locator("button").count(), 3);
  await page
    .locator("article:last-child")
    .evaluate((el) => (el.style.opacity = "0"));
  await page.locator('body > [data-exporter-response="2"]').waitFor();
  const latestTab = await open(() =>
    latest.getByRole("button", { name: "Export this response to PDF" }).click(),
  );
  const latestText = await latestTab.locator(".paper").innerText();
  assert.match(latestText, /Newest reply/);
  assert.doesNotMatch(latestText, /Older reply|Latest question/);
  await latestTab.close();
  await page.bringToFront();
  await page.evaluate(() => {
    document.querySelector("main").innerHTML = [1, 2, 3, 4]
      .map(
        (n) =>
          '<article style="padding-top:85vh"><div>' +
          (n === 2 ? "<p>Sample 2</p>" : "<span>Sample " + n + "</span>") +
          '</div><div><button data-testid="copy-turn-action-button">Copy</button><button>Share</button></div></article>',
      )
      .join("");
  });
  for (const n of [4, 3, 2, 1]) {
    await page
      .locator("article")
      .nth(n - 1)
      .locator("button")
      .first()
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    const controls = page.locator(
      '[data-exporter-response="' + n + '"] button',
    );
    await controls.last().waitFor();
    assert.equal(await controls.count(), 3);
    const sample = await open(() => controls.last().click());
    assert.deepEqual(
      (await sample.locator(".paper").innerText()).match(/Sample \d/g),
      ["Sample " + n],
    );
    await sample.close();
    await page.bringToFront();
  }
  // The live combined layout has a prompt and a response in a single
  // wrapper, with hidden spacers, a progress button and a separate footer.
  await page.evaluate(() => {
    document.querySelector("main").innerHTML = [1, 2, 3]
      .map(
        (n) => `
      <div class="combined" style="padding-top:80vh"><div>
        <div style="display:contents"><h4 class="sr-only"><span>You said:</span></h4>
        <div class="items-end"><div class="whitespace-pre-wrap">Prompt ${n}</div></div></div>
        <div aria-hidden="true"></div><div><button>Worked for 1m</button></div>
        <div aria-hidden="true" style="height:0;overflow:hidden"><p>Hidden notes</p></div>
        <div><h4 class="sr-only"><span>ChatGPT said:</span><span hidden>Time</span></h4>
        <div class="result"><p>Answer ${n}</p><p>Conclusion ${n}</p></div></div>
      </div><span aria-hidden="true"></span><div class="native"><div style="display:flex;width:160px">
        ${["Copy", "Feedback", "Read aloud", "Share", "More actions"].map((name) => '<button aria-label="' + name + '" style="width:32px;height:32px"></button>').join("")}
      </div></div></div>`,
      )
      .join("");
  });
  for (const n of [3, 2, 1]) {
    const turn = page.locator(".combined").nth(n - 1);
    const native = turn.locator(".native");
    await native.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const buttons = turn.locator(".result .single button");
    await buttons.last().waitFor();
    assert.equal(await turn.locator(".single button").count(), 3);
    const right = await buttons.last().boundingBox();
    const line = await native.boundingBox();
    assert.ok(
      Math.abs(right.x + right.width - line.x - line.width) < 2 &&
        right.y + right.height <= line.y,
    );
    const preview = await open(() => buttons.nth(n - 1).click());
    const text = await preview.locator(".paper").innerText();
    assert.deepEqual(text.match(/(?:Answer|Conclusion) \d/g), [
      "Answer " + n,
      "Conclusion " + n,
    ]);
    assert.doesNotMatch(text, /Prompt|Hidden notes|Worked for/);
    await preview.close();
    await page.bringToFront();
  }
  await page.bringToFront();
  await page.evaluate(() => {
    document.querySelector("main").innerHTML =
      "<div><p>First sentence</p><p>Second sentence</p></div>";
  });
  await click('[aria-label="Word"]');
  const manual = await open(() => page.getByText("First sentence").click());
  assert.match(await manual.locator(".paper").innerText(), /Second sentence/);
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  console.log(
    "Selection, prompt privacy, preferences, offline package, DOCX, print command and vector PDF OK",
  );
} catch (error) {
  console.log("Page errors", errors);
  await (editor && !editor.isClosed() ? editor : page).screenshot({
    path: "artifacts/failure.png",
  });
  throw error;
} finally {
  await browser.close();
}
