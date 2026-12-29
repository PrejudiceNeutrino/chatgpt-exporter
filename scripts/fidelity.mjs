// Exercise the production content script, editor, Word download and Chromium print.
import { chromium } from "playwright";
import { resolve } from "node:path";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { unzipSync, strFromU8 } from "fflate";
const ext = resolve("dist");
mkdirSync("artifacts", { recursive: true });
const browser = await chromium.launchPersistentContext("", {
  channel: "chromium",
  executablePath: process.env.CHROME,
  headless: true,
  viewport: { width: 1050, height: 780 },
  args: ["--disable-extensions-except=" + ext, "--load-extension=" + ext],
});
browser.setDefaultTimeout(8000);
try {
  const long = "x+".repeat(110) + "y";
  const matrix = String.raw`\left[\begin{array}{cc|c}1&2&3\\4&5&6\end{array}\right]`;
  const rows = Array.from(
    { length: 95 },
    (_, i) => "<tr><td>Trial " + i + "</td><td>" + i * i + "</td></tr>",
  ).join("");
  const fixture = String.raw`<!doctype html><title>Export checks</title>
 <style>body{background:#171717;color:white}.curve{--ink:#148dcc}.curve text{fill:white;font-weight:700}.curve path{stroke:var(--ink);marker-end:url(#tip);stroke-width:3;fill:none}</style>
 <main><article data-turn="assistant"><h2>Notation</h2>
 <p>Vector <math><mstyle mathvariant="bold"><mi>x</mi></mstyle></math>, scalar <math><mi>x</mi></math>.</p>
 <p>Conflict <math><semantics><mi>x</mi><annotation encoding="application/x-tex">y</annotation></semantics></math></p>
 <p><math display="block"><mfrac bevelled="true"><mn>1</mn><mn>2</mn></mfrac></math></p>
 <p>$$\begin{aligned}x&amp;=1\\y&amp;=2\end{aligned}$$</p>
 <p>$$${matrix}$$</p><p>$$${long}$$</p>
 <math display="block"><mtable columnlines="solid"><mtr><mtd><mn>12</mn></mtd><mtd><mn>34</mn></mtd></mtr></mtable></math>
 <div style="background:#1d1d1d;border:1px solid #555;border-radius:16px;padding:14px;text-align:center;font:16px Arial">
 <div style="border:1px solid #555;border-radius:8px;padding:8px"><strong>Original equation</strong><math display="block"><mi>x</mi></math></div>
 <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
 <div style="border:1px solid #555;border-radius:8px;padding:8px">Word<div style="color:#49d479">Editable</div></div>
 <div style="border:1px solid #555;border-radius:8px;padding:8px">Google Docs<div style="color:#ffa650">Clipboard</div></div></div></div>
 <div style="background:#303030;border-radius:22px;overflow:hidden;font:15px Arial">
 <div style="background:#303030;padding:10px 22px;font-weight:600">Plain text</div>
 <div style="padding:0 22px 14px"><code>application/x-vnd.google-docs-document-slice-clip+wrapped</code></div></div>
 <p>Inline colour <math><mi mathcolor="red">z</mi></math> retained.</p>
 <figure><svg class="curve" width="300" height="100" viewBox="0 0 300 100"><defs><marker id="tip" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><polygon points="0,0 4,2 0,4" fill="#148dcc"/></marker></defs><path d="M10 90 Q100 5 280 18"/><text x="120" y="70">Signal</text></svg><figcaption>Figure 1. Signal</figcaption></figure>
 </article><article data-turn="assistant"><h2>Measurement series</h2>
 <p style="color:#00ff77">Verified result</p><p><span style="color:#ff4422">Failed result</span></p>
 <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;font:16px Arial">
 <div style="border-radius:10px;background:#222;padding:12px">Constant A</div>
 <div style="border-radius:10px;background:#222;padding:12px">Constant B</div>
 <div style="grid-column:1/-1;background:#222;border-radius:10px;padding:12px">Completion
 <div aria-hidden="true" style="background:#444;height:9px"><div style="height:100%;width:75%;background:#0499ff"></div></div></div></div>
 <svg width="400" height="130" aria-label="Catalyst bars" viewBox="0 0 400 130">
 ${["Control", "Catalyst A", "Catalyst B", "Catalyst C"]
   .map(
     (
       name,
       i,
     ) => `<rect x="${i * 100 + 20}" y="${90 - 25 * i}" width="60" height="${15 + 25 * i}" fill="#215197"/>
 ${
   i === 3
     ? '<text x="350" y="123" text-anchor="middle" fill="white" font-size="12">Catalyst C</text>'
     : `<foreignObject x="${100 * i}" y="108" width="100" height="22"><div style="text-align:center;color:white;font:12px/20px Arial">${name}</div></foreignObject>`
 }`,
   )
   .join("")}
 </svg>
 <canvas width="200" height="40" aria-label="Benchmark"></canvas>
 <script>const c=document.querySelector("canvas").getContext("2d");c.fillStyle="#fff";c.fillText("Catalyst A",20,36)</script>
 <table><caption>Table 1. Readings</caption><thead><tr><th>Trial number</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table></article></main>`;
  await browser.route("https://**/*", (r) =>
    r.request().url() === "https://chatgpt.com/c/validation"
      ? r.fulfill({ contentType: "text/html", body: fixture })
      : r.abort(),
  );
  const page = await browser.newPage();
  await page.goto("https://chatgpt.com/c/validation");
  const [editor] = await Promise.all([
    browser.waitForEvent("page"),
    page
      .locator(".single")
      .first()
      .getByRole("button", { name: "Export this response to PDF" })
      .click(),
  ]);
  await editor.locator(".page-sheet").first().waitFor();
  const divider = editor.getByRole("separator", {
    name: "Settings panel width",
  });
  const sidebar = editor.locator("aside");
  const more = sidebar.locator(".notice summary");
  await more.click();
  assert.ok(await sidebar.locator(".notice details").evaluate((el) => el.open));
  await more.click();
  const startWidth = (await sidebar.boundingBox()).width;
  const handle = await divider.boundingBox();
  await editor.mouse.move(handle.x + 2, handle.y + 180);
  await editor.mouse.down();
  await editor.mouse.move(handle.x + 102, handle.y + 180, { steps: 6 });
  await editor.mouse.up();
  assert.equal((await sidebar.boundingBox()).width, startWidth + 100);
  assert.equal(
    await editor.evaluate(() =>
      Number(localStorage.getItem("export-sidebar-width")),
    ),
    startWidth + 100,
  );
  await divider.press("Home");
  assert.equal((await sidebar.boundingBox()).width, 288);
  await editor
    .locator("aside summary")
    .filter({ hasText: "Typography" })
    .click();
  const panel = editor.locator("aside .panel");
  for (const key of ["Home", "End", "Enter"]) {
    await divider.press(key);
    assert.ok(
      await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await sidebar.screenshot({ path: "artifacts/sidebar-" + key + ".png" });
  }
  await editor
    .locator("aside summary")
    .filter({ hasText: "Typography" })
    .click();
  await panel.evaluate((el) => (el.scrollTop = 0));
  const cards = editor.locator(".paper .chat-card");
  const card = cards.first();
  const rounded = editor.locator('.paper pre[data-language="Plain text"]');
  await rounded.waitFor();
  assert.equal(await cards.count(), 1);
  assert.equal(
    await rounded.innerText(),
    "application/x-vnd.google-docs-document-slice-clip+wrapped",
  );
  assert.equal(
    await rounded.evaluate((el) => getComputedStyle(el).overflow),
    "clip",
  );
  await rounded.screenshot({ path: "artifacts/rounded.png" });
  await card.waitFor();
  const left = await card.getByText("Editable").boundingBox();
  const right = await card.getByText("Clipboard").boundingBox();
  assert.ok(right.x > left.x + 160 && Math.abs(right.y - left.y) < 2);
  await card.screenshot({ path: "artifacts/chat-card.png" });
  await editor.getByText("Select all").click();
  await editor.locator(".paper table").first().waitFor();
  assert.match(
    await editor.locator(".choices .pair").first().innerText(),
    /\u2026/,
  );
  const chart = editor.locator('.paper img[alt="Catalyst bars"]');
  const ticks = await chart.evaluate(async (img) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 400;
    canvas.height = 130;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 400, 130);
    ctx.drawImage(img, 0, 0, 400, 130);
    return [0, 1, 2, 3].map(
      (i) =>
        Array.from(ctx.getImageData(i * 100, 107, 100, 23).data).filter(
          (v, k) => k % 4 === 0 && v < 175,
        ).length,
    );
  });
  assert.ok(
    ticks.every((count) => count > 25),
    "Missing bottom tick ink: " + ticks,
  );
  await chart.screenshot({ path: "artifacts/chart-labels.png" });
  await editor.locator(".canvas").evaluate((el) => (el.scrollTop = 0));
  assert.equal(
    await editor
      .locator(".paper .document-title")
      .evaluate((el) => getComputedStyle(el).borderBottomStyle),
    "solid",
  );
  assert.ok(
    await editor
      .locator(".choices .excerpt-fade")
      .first()
      .evaluate((el) => getComputedStyle(el).maskImage.includes("gradient")),
  );
  const grid = cards.filter({ hasText: "Constant A" });
  await grid.waitFor();
  const first = await grid.getByText("Constant A").boundingBox();
  const second = await grid.getByText("Constant B").boundingBox();
  assert.ok(second.x > first.x && second.y === first.y);
  assert.ok(
    await grid.evaluate((el) =>
      [...el.querySelectorAll("div")].some(
        (d) =>
          d.style.backgroundColor === "rgb(4, 153, 255)" &&
          d.offsetHeight === 9,
      ),
    ),
  );
  for (const [label, channel] of [
    ["Verified result", 1],
    ["Failed result", 0],
  ]) {
    const rgb = await editor
      .locator(".paper")
      .getByText(label, { exact: true })
      .evaluate((el) => getComputedStyle(el).color.match(/\d+/g).map(Number));
    assert.equal(rgb[channel], Math.max(...rgb));
  }
  assert.ok(
    await editor
      .locator('.paper img[alt="Benchmark"]')
      .evaluate(async (img) => {
        await img.decode();
        const c = document.createElement("canvas").getContext("2d");
        c.drawImage(img, 0, 0);
        const pixels = c.getImageData(0, 0, 200, 40).data;
        return (
          pixels[3] === 255 &&
          pixels[0] < 50 &&
          pixels.some((v, i) => i % 4 === 0 && v > 180)
        );
      }),
  );
  await editor.getByText("Manual page breaks").click();
  await editor.getByText(/New page before Measurement/).click();
  await editor.evaluate(() => document.fonts.ready);
  await editor
    .locator(".paper img")
    .first()
    .evaluate((el) => el.decode());
  const data = await editor.locator(".paper").evaluate((root) => {
    const formulas = [...root.querySelectorAll(".formula")];
    const series = root.querySelector("table").closest(".page-sheet")
      .dataset.page;
    return {
      pages: root.querySelectorAll(".page-sheet").length,
      series,
      headers: root.querySelectorAll("thead").length,
      rows: root.querySelectorAll("tbody tr").length,
      bold: getComputedStyle(formulas[0].querySelector("mi")).fontWeight,
      conflict: formulas[2].querySelector("mi")?.textContent,
      scale: Number(formulas[6].style.zoom),
      wrapped: new Set(
        [...formulas[6].querySelectorAll(".katex-html .katex-base")].map(
          (el) => el.offsetTop,
        ),
      ).size,
      columns: formulas[5].querySelector("mtable")?.getAttribute("columnlines"),
      overflow: [...root.querySelectorAll(".page-body")].map(
        (el) => el.scrollWidth - el.clientWidth,
      ),
      svg: decodeURIComponent(root.querySelector("img").src),
    };
  });
  console.log("PDF layout", { ...data, svg: undefined });
  assert.equal(data.bold, "700");
  assert.equal(data.conflict, "x");
  assert.equal(data.rows, 95);
  assert.ok(data.scale >= 0.75 && data.wrapped > 1);
  assert.match(data.columns, /solid/);
  assert.equal(data.series, "2");
  assert.equal(data.headers, data.pages - 1);
  assert.ok(data.overflow.every((x) => x <= 2));
  assert.match(data.svg, /marker-end="url\(/);
  const gap = editor.getByLabel("Page gap");
  assert.deepEqual(await gap.locator("option").allTextContents(), [
    "None",
    "Gap 2 px",
    "Gap 4 px",
    "Gap 6 px",
    "Gap 8 px",
    "Gap 24 px",
  ]);
  await gap.selectOption("0");
  const pageGap = () =>
    editor
      .locator(".page-sheet")
      .evaluateAll(
        ([a, b]) =>
          b.getBoundingClientRect().top - a.getBoundingClientRect().bottom,
      );
  assert.ok(Math.abs(await pageGap()) < 1);
  await editor.getByLabel("Preview zoom").selectOption("page");
  await gap.selectOption("6");
  assert.ok(Math.abs((await pageGap()) - 6) < 1);
  await editor.getByLabel("Next page").click();
  await editor.waitForFunction(
    () => document.querySelector('[aria-label="Page number"]').value === "2",
  );
  await editor.getByLabel("Zoom in").click();
  const jump = editor.getByLabel("Page number");
  await jump.fill("1");
  await jump.press("Enter");
  await editor.waitForFunction(
    () => document.querySelector(".canvas").scrollTop === 0,
  );
  assert.equal(await jump.inputValue(), "1");
  await editor.screenshot({ path: "artifacts/page-controls.png" });
  await editor.getByLabel("Preview zoom").selectOption("0.25");
  await jump.fill("5");
  await jump.press("Enter");
  await editor.getByLabel("Previous page").click();
  await editor.waitForFunction(
    () => document.querySelector('[aria-label="Page number"]').value === "4",
  );
  const pdf = await editor.pdf({
    path: "artifacts/fidelity.pdf",
    preferCSSPageSize: true,
    printBackground: true,
  });
  assert.equal((await PDFDocument.load(pdf)).getPageCount(), data.pages);
  // Only the source canvas should be rasterized.
  const raw = pdf.toString("latin1");
  assert.equal(raw.split("/Subtype /Image").length - 1, 1);
  assert.match(raw, /\/Subtype \/Image\s+\/Width 200\s+\/Height 40/);
  await editor.screenshot({ path: "artifacts/fidelity-editor.png" });
  await editor.getByRole("button", { name: "Word", exact: true }).click();
  for (const destination of ["Google Docs", "PDF", "Word"]) {
    await editor
      .getByRole("button", { name: destination, exact: true })
      .click();
    const scale = editor.getByLabel("Preview zoom");
    await scale.selectOption("1");
    assert.equal(await gap.inputValue(), "6");
    assert.ok(
      await jump.evaluate(
        (el) =>
          el.offsetWidth < 30 &&
          getComputedStyle(el).fontSize ===
            getComputedStyle(el.nextElementSibling).fontSize,
      ),
    );
    const wheel = (deltaY) =>
      editor.locator(".canvas").evaluate(
        (el, deltaY) =>
          el.dispatchEvent(
            new WheelEvent("wheel", {
              ctrlKey: true,
              deltaY,
              bubbles: true,
              cancelable: true,
            }),
          ),
        deltaY,
      );
    const width = () =>
      editor
        .locator(".page-sheet")
        .first()
        .evaluate((el) => el.getBoundingClientRect().width);
    const original = await width();
    assert.equal(await wheel(-100), false);
    await editor.waitForFunction(
      () =>
        document.querySelector('[aria-label="Preview zoom"]').value === "1.25",
    );
    assert.ok(Math.abs((await width()) - original * 1.25) < 1);
    assert.equal(await wheel(100), false);
    await editor.waitForFunction(
      () => document.querySelector('[aria-label="Preview zoom"]').value === "1",
    );
    assert.ok(Math.abs((await width()) - original) < 1);
  }
  const [download] = await Promise.all([
    editor.waitForEvent("download"),
    editor.getByText("Download Word").click(),
  ]);
  await download.saveAs("artifacts/fidelity.docx");
  const files = unzipSync(readFileSync("artifacts/fidelity.docx"));
  const xml = strFromU8(files["word/document.xml"]);
  assert.ok(xml.includes('<w:bottom w:val="single" w:color="B8C8D4"'));
  assert.match(xml, /<m:sty m:val="b"/);
  assert.match(xml, /<m:type m:val="skw"/);
  assert.equal(xml.match(/<m:eqArr>/g)?.length, 2);
  assert.match(xml, /w:type="page"/);
  assert.ok(
    !xml.includes("[Equation source:"),
    await editor.locator("footer").innerText(),
  );
  const images = Object.keys(files).filter((n) => n.endsWith(".png"));
  assert.equal(images.length, 6);
  const coloredParagraph = xml
    .split("</w:p>")
    .find((p) => p.includes("Inline colour"));
  assert.ok(
    coloredParagraph?.includes("<wp:inline>") &&
      coloredParagraph.includes("retained."),
  );
  const hasRed = await editor.evaluate(
    async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
      return pixels.some(
        (v, i) =>
          i % 4 === 0 && v > 175 && pixels[i + 1] < 120 && pixels[i + 2] < 120,
      );
    },
    "data:image/png;base64," + Buffer.from(files[images[2]]).toString("base64"),
  );
  assert.ok(hasRed, "The inline variable lost its color");
  assert.match(xml, /embedded as images to preserve notation/);
  assert.match(
    await editor.locator("footer").innerText(),
    /Embedded as a high-resolution image/,
  );
  writeFileSync("artifacts/native-partition.png", files[images[1]]);
  writeFileSync("artifacts/partition.png", files[images[0]]);
  assert.match(
    strFromU8(files[Object.keys(files).find((n) => n.endsWith(".svg"))]),
    /marker-end="url\(/,
  );
  await editor.getByLabel("Formatting preset").selectOption("2");
  await editor.getByRole("button", { name: "PDF", exact: true }).click();
  assert.equal(await editor.getByLabel("Formatting preset").inputValue(), "0");
  await editor.getByRole("button", { name: "Word", exact: true }).click();
  assert.equal(await editor.getByLabel("Formatting preset").inputValue(), "2");
  console.log(
    "Word math, matrix fallback, vector diagram, page breaks and destination defaults OK",
  );
} finally {
  await browser.close();
}
