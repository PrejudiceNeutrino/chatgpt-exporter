// Exercise the installed editor, Chrome fetch, multipart DOCX and resulting tab.
// Simulates consent and Google servers. No credentials, account or live Google traffic.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { JSDOM } from "jsdom";
import { strFromU8, unzipSync } from "fflate";

const extension = resolve("dist");
const drive = "https://www.googleapis.com";
const docs = "https://docs.googleapis.com";
const scope = drive + "/auth/drive.file";
const files = "/drive/v3/files";
const mime = "application/vnd.google-apps.document";
const folderType = "application/vnd.google-apps.folder";
const errors = [];
const created = [];
const opened = [];
const requests = [];
const browser = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  executablePath: process.env.CHROME,
  viewport: { width: 1360, height: 920 },
  args: [
    "--disable-extensions-except=" + extension,
    "--load-extension=" + extension,
    "--host-resolver-rules=MAP * ~NOTFOUND",
    "--disable-background-networking",
  ],
});
browser.setDefaultTimeout(10000);
let failure = false;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
};

// Read the actual upload bytes. This approximates a Docs import preserving
// all Word text but flattening the equations, so an explicit warning is required.
function importWord(request) {
  const payload = request.postDataBuffer();
  assert.match(
    request.headers()["content-type"],
    /^multipart\/related; boundary=/,
  );
  const start = payload.indexOf(Buffer.from("PK\x03\x04", "binary"));
  assert.ok(start > 0);
  const metadata = JSON.parse(
    payload.subarray(0, start).toString().split("\r\n\r\n")[1].split("\r\n")[0],
  );
  const parts = unzipSync(payload.subarray(start));
  const xml = strFromU8(parts["word/document.xml"]);
  assert.match(xml, /<m:oMath>/);
  assert.ok(Object.keys(parts).some((key) => key.endsWith(".png")));
  assert.doesNotMatch(strFromU8(parts["customXml/item1.xml"]), /chatgpt.com/);
  const doc = new JSDOM(xml, { contentType: "text/xml" }).window.document;
  const paragraphs = Array.from(doc.getElementsByTagName("w:p"));
  const text = paragraphs
    .map((p) =>
      Array.from(p.getElementsByTagName("w:t"), (t) => t.textContent).join(""),
    )
    .join("\n");
  assert.match(text, /Equation sources/);
  assert.match(text, /embedded as (an image|images) to preserve notation/);
  assert.ok(
    Object.keys(parts).filter((key) => key.endsWith(".png")).length > 1,
  );
  assert.match(text, /\\ce\{2H2 \+ O2 -> 2H2O\}/);
  return { metadata, text };
}

async function intercept(route) {
  const request = route.request();
  const url = new URL(request.url());
  const method = request.method();
  const reply = (data, status = 200) =>
    route.fulfill({ headers: cors, json: data, status });
  if (method === "OPTIONS")
    return route.fulfill({ headers: cors, status: 204 });
  if (url.origin === "https://docs.google.com") {
    assert.equal(method, "GET");
    assert.match(url.pathname, /^\/document\/d\/fixture-\d+\/edit$/);
    opened.push(url.href);
    return route.fulfill({
      contentType: "text/html",
      body: "<title>Mock document</title>",
    });
  }
  assert.ok([drive, docs].includes(url.origin));
  assert.equal(request.headers().authorization, "Bearer mock-consent");
  requests.push(method + " " + url.pathname);
  if (url.origin === drive) {
    if (url.pathname === files && method === "GET") {
      assert.ok(url.searchParams.get("q").includes(folderType));
      return reply({
        files: [
          {
            id: "folder-1",
            name: "Existing",
            capabilities: { canAddChildren: true },
          },
        ],
      });
    }
    assert.equal(method, "POST");
    let metadata,
      text = "";
    if (url.pathname === "/upload" + files) {
      assert.equal(url.searchParams.get("uploadType"), "multipart");
      ({ metadata, text } = importWord(request));
    } else {
      assert.equal(url.pathname, files);
      metadata = request.postDataJSON();
      if (metadata.mimeType === folderType) {
        assert.equal(metadata.name, "Lab folder");
        return reply({ id: "folder-2", name: metadata.name });
      }
    }
    assert.equal(metadata.mimeType, mime);
    assert.deepEqual(metadata.parents, ["folder-2"]);
    const id = "fixture-" + (created.length + 1);
    created.push({ id, text, name: metadata.name, mode: "PAGES" });
    return reply({ id, mimeType: mime });
  }
  const doc = created.at(-1);
  const path = "/v1/documents/" + doc.id;
  if (method === "POST") {
    assert.equal(url.pathname, path + ":batchUpdate");
    const { requests } = request.postDataJSON();
    if (requests[0].insertText) {
      doc.text = requests[0].insertText.text;
      assert.ok(requests.some((x) => x.updateTextStyle));
      assert.ok(requests.some((x) => x.updateParagraphStyle));
    } else {
      assert.equal(
        requests[0].updateDocumentStyle.fields,
        "documentFormat.documentMode",
      );
      doc.mode =
        requests[0].updateDocumentStyle.documentStyle.documentFormat.documentMode;
    }
    return reply({ documentId: doc.id });
  }
  assert.equal(url.pathname, path);
  assert.equal(method, "GET");
  const content = (failure ? "lost content" : doc.text) + "\n";
  return reply({
    documentStyle: { documentFormat: { documentMode: doc.mode } },
    body: {
      content: [
        {
          paragraph: {
            elements: [{ textRun: { content } }, { inlineObjectElement: {} }],
          },
        },
      ],
    },
  });
}

let page;
try {
  await browser.route(/^https?:\/\//, async (route) => {
    try {
      await intercept(route);
    } catch (error) {
      errors.push(error.message);
      await route.abort();
    }
  });
  const worker =
    browser.serviceWorkers()[0] ??
    (await browser.waitForEvent("serviceworker"));
  page = await browser.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const manifest = chrome.runtime.getManifest();
    const scope = "https://www.googleapis.com/auth/drive.file";
    chrome.runtime.getManifest = () => ({
      ...manifest,
      oauth2: { client_id: "mock", scopes: [scope] },
    });
    window.authorizations = [];
    const mockConsent = async (options) => {
      window.authorizations.push(options);
      return { token: "mock-consent", grantedScopes: [scope] };
    };
    if (chrome.identity) chrome.identity.getAuthToken = mockConsent;
    else
      Object.defineProperty(chrome, "identity", {
        value: { getAuthToken: mockConsent },
      });
    window.mocked =
      chrome.identity.getAuthToken === mockConsent &&
      chrome.runtime.getManifest().oauth2.client_id === "mock";
  });
  await page.goto(new URL("editor.html#sample", worker.url()).href);
  assert.equal(
    await page.evaluate(() => window.mocked),
    true,
    "No Google action without a stubbed identity",
  );
  await page.locator(".paper").waitFor();
  await page.getByText(/Drive folder ·/).click();
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Load app folders").click();
  const folders = page.getByLabel("Destination folder");
  await folders.selectOption("folder-1");
  await page.getByLabel("New folder").fill("Lab folder");
  await button("Create and select").click();
  await page.waitForFunction(
    () => document.querySelector('option[value="folder-2"]')?.selected,
  );
  const title = page.getByRole("textbox", {
    name: "Document title",
    exact: true,
  });
  const exportButton = button("Create Google Doc");
  const exportDoc = async (name) => {
    await title.fill(name);
    const openedTab = browser.waitForEvent("page").catch(() => undefined);
    await exportButton.click();
    await page.getByRole("status").or(page.getByRole("alert")).waitFor();
    assert.deepEqual(errors, []);
    assert.equal(
      await page.getByRole("alert").count(),
      0,
      await page.locator("footer").innerText(),
    );
    const expected =
      "https://docs.google.com/document/d/" + created.at(-1).id + "/edit";
    assert.equal(
      await page.getByRole("link", { name: "Open Doc" }).getAttribute("href"),
      expected,
    );
    assert.equal(created.at(-1).mode, "PAGELESS");
    assert.equal(created.at(-1).name, name);
    const tab = await openedTab;
    assert.ok(tab, "expected a tab for the new document");
    await tab.waitForURL(expected);
    assert.equal(await tab.title(), "Mock document");
    await tab.close();
    await page.bringToFront();
  };
  await exportDoc("Word conversion");
  assert.match(
    await page.locator("footer").innerText(),
    /0 equation object\(s\) for 9/,
  );
  assert.match(
    await page.locator("footer").innerText(),
    /Embedded as a high-resolution image/,
  );
  assert.match(created[0].text, /Derive the integral/);
  await page.getByLabel("Equation handling").selectOption("source");
  await page.getByText(/2 of 2 responses/).click();
  await page.getByText("Include matching prompts").click();
  await page.locator(".choices input").last().uncheck();
  await exportDoc("Source conversion");
  assert.doesNotMatch(created[1].text, /Linear algebra|Derive the integral/);
  assert.match(created[1].text, /Calculus/);
  assert.match(created[1].text, /\\int_0\^1/);
  assert.match(await page.locator("footer").innerText(), /editable TeX/);
  failure = true;
  await title.fill("Bad readback");
  await exportButton.click();
  await page.getByRole("alert").waitFor();
  assert.match(
    await page.getByRole("alert").innerText(),
    /saved text differs.*fixture-3/,
  );
  assert.equal(await page.getByRole("status").count(), 0);
  assert.equal(await page.getByRole("link", { name: "Open Doc" }).count(), 0);
  assert.equal(created.length, 3);
  assert.equal(opened.length, 2);
  assert.deepEqual(
    await page.evaluate(() => window.authorizations),
    Array.from({ length: 5 }, () => ({ interactive: true, scopes: [scope] })),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Packaged Google editor with simulated authorization and APIs passed: folder list/create, Word upload, source selection, pageless readback, warnings, automatic opening and rejected mismatched response.",
  );
} catch (error) {
  console.error({
    errors,
    requests,
    footer: page
      ? await page
          .locator("footer")
          .innerText({ timeout: 1000 })
          .catch(() => "not loaded")
      : "no page",
  });
  throw error;
} finally {
  await browser.close();
}
