// End-to-end offline regression. Exercise the shipped content script, editor,
// conversion adapter and multipart transport. Neither consent nor Drive is live.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { JSDOM } from "jsdom";
import { unzipSync, strFromU8 } from "fflate";

const extension = resolve("dist");
const fixture = readFileSync("tests/fixtures/scientific-import.html", "utf8");
const title = "First-order decay in a model reactor";
const chat = "https://chatgpt.com/c/synthetic-scientific-import";
const api = "https://docs.googleapis.com/v1/documents/";
const scope = "https://www.googleapis.com/auth/drive.file";
const links = ["https://example.org/data", "https://example.org/reference"];
const sections = [
  "Reaction kinetics",
  "Concentration series",
  "Analysis procedure",
  "Linear calibration",
];
const expected = [
  "c_0",
  "t",
  String.raw`\frac{dc}{dt}=-kc`,
  "c(t)=c_0 e^{-kt}",
  String.raw`\ce{2H2O2 ->[catalase] 2H2O + O2}`,
  String.raw`\frac{1}{2}`,
  String.raw`\frac{1}{4}`,
  String.raw`X=\begin{bmatrix}1&0\\1&60\\1&120\end{bmatrix}`,
  String.raw`\mathbf{y}=X\boldsymbol{\beta}+\boldsymbol{\epsilon}`,
  String.raw`k=\frac{\ln 2}{60}`,
];
const originals = ["Decay curve", "Synthetic signal swatches"];
const xml = (s) => new JSDOM(s, { contentType: "text/xml" }).window.document;
const all = (root, name) => Array.from(root.getElementsByTagName(name));
const first = (root, name) => all(root, name)[0];
const attr = (root, name, key = "w:val") =>
  first(root, name)?.getAttribute(key);
const runs = (p) =>
  all(p, "*")
    .map((t) =>
      t.tagName === "w:t" ? t.textContent : t.tagName === "w:br" ? "\n" : "",
    )
    .join("");
const uploads = [];
const failures = [];

function inspect(request) {
  const boundary = request
    .headers()
    ["content-type"].match(/^multipart\/related; boundary=(.+)$/)?.[1];
  assert.ok(boundary, "Expected a multipart upload");
  const body = request.postDataBuffer();
  const start = body.indexOf(Buffer.from("PK\x03\x04", "binary"));
  const end = body.lastIndexOf("\r\n--" + boundary + "--\r\n");
  assert.ok(start > 0 && end > start);
  const metadata = JSON.parse(
    body.subarray(0, start).toString().split("\r\n\r\n")[1].split("\r\n")[0],
  );
  assert.deepEqual(metadata, {
    name: title,
    mimeType: "application/vnd.google-apps.document",
  });
  const bytes = body.subarray(start, end);
  const files = unzipSync(bytes);
  const part = (name) => xml(strFromU8(files[name]));
  const doc = part("word/document.xml"),
    styles = part("word/styles.xml"),
    sources = part("customXml/item1.xml");
  const rels = new Map(
    all(part("word/_rels/document.xml.rels"), "Relationship").map((r) => [
      r.getAttribute("Id"),
      r.getAttribute("Target"),
    ]),
  );
  const paragraphs = all(doc, "w:p").map(runs);
  const text = paragraphs.join("\n");
  assert.equal(paragraphs[0], title);
  assert.doesNotMatch(text, /Excluded synthetic prompt|unavailable/);
  assert.doesNotMatch(
    strFromU8(files["customXml/item1.xml"]),
    /chatgpt\.com|synthetic-turn-id|prompt-should-not-travel/,
  );
  const checkpoints = [
    ...sections.slice(0, 2),
    "Time (s)",
    "Figure 1.",
    sections[2],
    "Normalize each reading",
    "Check the zero-time reference",
    "Retain the time unit",
    "Compare adjacent ratios",
    "Use the same baseline",
    "Figure 2.",
    sections[3],
    "from math import log",
    "End of laboratory note.",
    "Equation sources",
  ];
  let cursor = 0;
  for (const label of checkpoints) {
    const at = text.indexOf(label, cursor);
    assert.ok(at >= 0, "Missing or displaced " + label);
    cursor = at + label.length;
  }
  const refs = all(sources, "equation");
  assert.deepEqual(
    refs.map((n) => first(n, "tex").textContent),
    expected,
  );
  const expressions = refs.map((node, i) => {
    assert.equal(node.getAttribute("index"), String(i + 1));
    const display = node.getAttribute("display") === "true";
    const wrapped = display
      ? "\\[" + expected[i] + "\\]"
      : "\\(" + expected[i] + "\\)";
    assert.ok(first(node, "mathml").textContent.includes("<math"));
    assert.equal(
      paragraphs.filter((p) => p === "[" + (i + 1) + "] " + wrapped).length,
      1,
      "Missing appendix entry " + (i + 1),
    );
    return { index: i + 1, tex: expected[i], display };
  });
  const table = first(doc, "w:tbl");
  assert.equal(all(table, "w:tr").length, 4);
  assert.equal(all(table, "w:tc").length, 12);
  assert.deepEqual(
    all(table, "w:tr").map((row) => all(row, "w:tc").slice(0, 2).map(runs)),
    [
      ["Time (s)", "Concentration (mM)"],
      ["0", "80"],
      ["60", "40"],
      ["120", "20"],
    ],
  );
  assert.deepEqual(
    all(doc, "w:hyperlink").map((n) => rels.get(n.getAttribute("r:id"))),
    links,
  );
  const citation = all(doc, "w:hyperlink")[1];
  assert.equal(runs(citation), "[1]");
  assert.equal(attr(citation, "w:color"), "215795");
  assert.deepEqual(
    all(doc, "w:ilvl").map((node) => node.getAttribute("w:val")),
    ["0", "1", "1", "0"],
  );
  assert.deepEqual(
    all(doc, "w:vertAlign").map((node) => node.getAttribute("w:val")),
    ["subscript", "subscript", "superscript"],
  );
  const visualStyles = {};
  for (const [id, font, size, align, after] of [
    ["Normal", "Times New Roman", 12, "left", 7],
    ["Heading2", "Times New Roman", 17, "left", 4],
    ["Title", "Times New Roman", 24, "center", 12],
    ["ExporterdisplayMath", "Cambria Math", 13, "center", 8],
    ["Exportercode", "Consolas", 11, "left", 7],
  ]) {
    const style = all(styles, "w:style").find(
      (node) => node.getAttribute("w:styleId") === id,
    );
    assert.equal(attr(style, "w:rFonts", "w:ascii"), font, id);
    assert.equal(attr(style, "w:sz"), String(size * 2), id);
    assert.equal(attr(style, "w:jc"), align, id);
    assert.equal(attr(style, "w:spacing", "w:after"), String(after * 20), id);
    visualStyles[id] = {
      font,
      size,
      align,
      after,
      line: Number(attr(style, "w:spacing", "w:line")) / 240,
    };
  }
  assert.equal(visualStyles.Normal.line, 1.6);
  const intro = all(doc, "w:p").find((p) => runs(p).startsWith("These values"));
  assert.equal(attr(intro, "w:pStyle"), "Normal");
  assert.equal(attr(intro, "w:rFonts", "w:ascii"), "Times New Roman");
  assert.equal(attr(intro, "w:sz"), "24");
  assert.ok(first(intro, "w:b") && first(intro, "w:i"));
  assert.ok(all(doc, "m:oMathPara").length >= 1);
  for (const display of all(doc, "m:oMathPara"))
    assert.equal(attr(display, "m:jc", "m:val"), "center");
  const graphics = all(doc, "w:drawing").map((draw) => {
    const alt = attr(draw, "wp:docPr", "descr");
    const key = rels.get(attr(draw, "a:blip", "r:embed"));
    const png = Buffer.from(files["word/" + key]);
    assert.equal(png.subarray(1, 4).toString(), "PNG");
    const px = png.readUInt32BE(16);
    const printed = Number(attr(draw, "wp:extent", "cx")) / 9525;
    assert.ok(px / printed >= 2, "Low-resolution graphic " + alt);
    return { alt, width: px, height: png.readUInt32BE(20) };
  });
  assert.deepEqual(
    graphics.filter((g) => originals.includes(g.alt)).map((g) => g.alt),
    originals,
  );
  const svg = rels.get(attr(doc, "asvg:svgBlip", "r:embed"));
  assert.match(strFromU8(files["word/" + svg]), /<path/);
  assert.match(first(sources, "diagram").textContent, /Concentration \(mM\)/);
  // Check the actual document order of native candidates and fallbacks.
  const bodyElements = Array.from(doc.getElementsByTagName("*")).filter(
    (el) =>
      el.tagName === "m:oMath" ||
      (el.tagName === "w:drawing" &&
        !originals.includes(attr(el, "wp:docPr", "descr"))) ||
      (el.tagName === "w:t" && el.textContent.startsWith("[Equation source: ")),
  );
  assert.equal(bodyElements.length, expected.length);
  const imageIndices = [];
  bodyElements.forEach((el, i) => {
    const spec = expressions[i];
    if (el.tagName === "m:oMath") {
      spec.render = "OMML";
      assert.ok(el.textContent.trim());
    } else if (el.tagName === "w:drawing") {
      spec.render = "image";
      assert.equal(attr(el, "wp:docPr", "descr"), spec.tex);
      imageIndices.push(i + 1);
    } else {
      spec.render = "source";
      assert.equal(el.textContent, "[Equation source: " + spec.tex + "]");
    }
  });
  for (const index of [1, 2, 3, 4, 6, 7, 10])
    assert.equal(
      expressions[index - 1].render,
      "OMML",
      "Expected native candidate " + index,
    );
  // OMML counts cannot catch an inverted ratio, dropped sign or displaced
  // exponent. Check ordered tokens and their mathematical roles directly.
  assert.deepEqual(
    all(doc, "m:oMath").map((m) => m.textContent),
    ["c0", "t", "dcdt=−kc", "c(t)=c0e−kt", "12", "14", "k=ln260"],
  );
  assert.deepEqual(
    all(doc, "m:f").map((f) => [
      first(f, "m:num").textContent,
      first(f, "m:den").textContent,
    ]),
    [
      ["dc", "dt"],
      ["1", "2"],
      ["1", "4"],
      ["ln2", "60"],
    ],
  );
  assert.equal(first(bodyElements[3], "m:sup").textContent, "−kt");
  assert.equal(first(bodyElements[0], "m:sub").textContent, "0");
  assert.equal(attr(bodyElements[2], "w:sz"), "26");
  assert.equal(attr(bodyElements[0], "w:sz"), "24");
  const fallback = uploads.length ? "source" : "image";
  for (const index of [5, 8, 9])
    assert.equal(
      expressions[index - 1].render,
      fallback,
      "Expected " + fallback + " for " + index,
    );
  if (fallback === "image") {
    assert.ok(imageIndices.length >= 3);
    assert.match(
      text,
      new RegExp(
        "Equations " +
          imageIndices.join(", ") +
          " are embedded as images to preserve notation",
      ),
    );
  } else {
    assert.equal(imageIndices.length, 0);
    assert.doesNotMatch(text, /embedded as images to preserve notation/);
  }
  return {
    bytes,
    text,
    metadata,
    summary: {
      title,
      sections,
      links,
      styles: visualStyles,
      expressions,
      graphics,
    },
    mode: "PAGES",
  };
}

const browser = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  executablePath: process.env.CHROME,
  viewport: { width: 1280, height: 900 },
  args: [
    "--disable-extensions-except=" + extension,
    "--load-extension=" + extension,
    "--host-resolver-rules=MAP * ~NOTFOUND",
    "--disable-background-networking",
  ],
});
browser.setDefaultTimeout(15000);
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
};
async function mock(route) {
  const request = route.request(),
    url = new URL(request.url());
  if (url.href === chat)
    return route.fulfill({ contentType: "text/html", body: fixture });
  if (
    url.origin === "https://docs.google.com" &&
    /^\/document\/d\/offline-\d\/edit$/.test(url.pathname)
  )
    return route.fulfill({
      contentType: "text/html",
      body: "<title>Simulated import</title>",
    });
  assert.ok(
    ["https://www.googleapis.com", "https://docs.googleapis.com"].includes(
      url.origin,
    ),
    "Unexpected network access",
  );
  if (request.method() === "OPTIONS")
    return route.fulfill({ headers, status: 204 });
  assert.equal(request.headers().authorization, "Bearer offline-only");
  const reply = (json) => route.fulfill({ headers, json });
  if (url.origin === "https://www.googleapis.com") {
    assert.equal(request.method(), "POST");
    assert.equal(url.pathname, "/upload/drive/v3/files");
    assert.equal(url.searchParams.get("uploadType"), "multipart");
    const upload = inspect(request);
    uploads.push(upload);
    return reply({
      id: "offline-" + uploads.length,
      mimeType: upload.metadata.mimeType,
    });
  }
  const current = uploads.at(-1),
    base = api + "offline-" + uploads.length;
  if (request.method() === "POST") {
    assert.equal(url.origin + url.pathname, base + ":batchUpdate");
    const { updateDocumentStyle } = request.postDataJSON().requests[0];
    assert.equal(updateDocumentStyle.fields, "documentFormat.documentMode");
    assert.equal(
      updateDocumentStyle.documentStyle.documentFormat.documentMode,
      "PAGELESS",
    );
    current.mode = "PAGELESS";
    return reply({ replies: [{}] });
  }
  assert.equal(url.origin + url.pathname, base);
  assert.equal(current.mode, "PAGELESS");
  // Simulated readback deliberately reports zero imported equations.
  return reply({
    documentStyle: { documentFormat: { documentMode: current.mode } },
    body: {
      content: [
        {
          paragraph: {
            elements: [{ textRun: { content: current.text + "\n" } }],
          },
        },
      ],
    },
  });
}

try {
  await browser.addInitScript(() => {
    if (
      location.protocol !== "chrome-extension:" ||
      location.pathname !== "/editor.html"
    )
      return;
    const manifest = chrome.runtime.getManifest();
    const scope = "https://www.googleapis.com/auth/drive.file";
    chrome.runtime.getManifest = () => ({
      ...manifest,
      oauth2: { client_id: "simulation", scopes: [scope] },
    });
    const stub = async () => ({
      token: "offline-only",
      grantedScopes: [scope],
    });
    if (chrome.identity) chrome.identity.getAuthToken = stub;
    else
      Object.defineProperty(chrome, "identity", {
        value: { getAuthToken: stub },
      });
    window.offlineTest = chrome.identity.getAuthToken === stub;
  });
  await browser.route(/^https?:\/\//, async (route) => {
    try {
      await mock(route);
    } catch (error) {
      failures.push(error);
      await route.abort();
    }
  });
  const page = await browser.newPage();
  await page.goto(chat);
  await page.locator("#swatches").evaluate((img) => img.decode());
  const [editor] = await Promise.all([
    browser.waitForEvent("page"),
    page
      .getByRole("button", {
        name: "Export this response to Google Docs",
        exact: true,
      })
      .click(),
  ]);
  await editor.locator(".paper").waitFor();
  assert.equal(
    await editor.evaluate(() => window.offlineTest),
    true,
    "Refusing to act without simulated consent",
  );
  await editor.getByLabel("Formatting preset").selectOption("2");
  await editor
    .getByRole("textbox", { name: "Document title", exact: true })
    .fill(title);
  assert.equal(
    await editor.locator(".paper .formula").count(),
    expected.length,
  );
  for (const fallback of ["image", "source"]) {
    if (fallback === "source") {
      await editor.getByText("Equations & diagrams", { exact: true }).click();
      await editor
        .getByLabel("Equations at risk of formatting loss")
        .selectOption("source");
    }
    await editor
      .getByRole("button", { name: "Create Google Doc", exact: true })
      .click();
    await editor
      .locator('footer [role="status"],footer [role="alert"]')
      .waitFor();
    if (failures.length) throw failures[0];
    const footer = await editor.locator("footer").innerText();
    assert.equal(
      await editor.locator('footer [role="alert"]').count(),
      0,
      footer,
    );
    assert.match(footer, /0 equation object\(s\) for 10/);
    // The simulated import stripped all structure. Each mismatch must
    // remain visible, including lost citation targets and non-native counts.
    assert.match(footer, /7 editable Word equation/);
    assert.match(footer, /different table count or dimensions/);
    assert.match(footer, /different number of list items/);
    assert.match(footer, /hyperlink destinations could not be confirmed/);
    assert.match(footer, /citation links could not be confirmed/);
    assert.match(footer, /headings could not be confirmed/);
    assert.match(
      footer,
      fallback === "image" ? /and 3 equation image/ : /and 0 equation image/,
    );
    if (fallback === "image")
      assert.match(footer, /Embedded as a high-resolution image/);
    else assert.match(footer, /source is visible in the document/);
    await editor.bringToFront();
  }
  assert.equal(uploads.length, 2);
  const { bytes, summary } = uploads[0];
  mkdirSync("artifacts", { recursive: true });
  writeFileSync("artifacts/scientific-import.docx", bytes);
  writeFileSync(
    "artifacts/scientific-import.json",
    JSON.stringify(summary, null, 2) + "\n",
  );
  console.log(
    "Offline scientific import passed. Both image and literal fallback modes checked.",
    summary.expressions.map((e) => e.render).join(", "),
    "Actual Google conversion not tested.",
  );
} finally {
  await browser.close();
}
