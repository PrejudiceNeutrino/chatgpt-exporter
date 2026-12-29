// Exercise the installed MV3 build against an intercepted, entirely synthetic page.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync, mkdirSync } from "node:fs";
import katex from "katex";

const extension = resolve("dist");
mkdirSync("artifacts", { recursive: true });
mkdirSync("docs/images", { recursive: true });
const browser = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  executablePath: process.env.CHROME,
  viewport: { width: 1200, height: 760 },
  deviceScaleFactor: 1.5,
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
const css = readFileSync(
  "node_modules/katex/dist/katex.min.css",
  "utf8",
).replaceAll("url(fonts/", "url(/fonts/");
const layout =
  "<style>" +
  css +
  " body {background:#151517;color:white;font:17px/1.5 Segoe UI}main{max-width:750px;margin:30px auto}article{margin:28px 0} figure{margin:20px auto;text-align:center}figcaption{font-size:14px;color:#bbb} article:first-child{background:#303033;padding:12px 18px;border-radius:20px;width:max-content;margin-left:auto;color:white} a{color:#88bfff} [data-message-author-role=user]{color:#aaa}</style>";
const eq = katex.renderToString(
  String.raw`x(t)=A\,e^{-\gamma t}\cos(\omega t+\phi)`,
  { displayMode: true },
);
const curve = (fn, color, dash = "") =>
  '<polyline fill="none" stroke="' +
  color +
  '" stroke-width="3" stroke-dasharray="' +
  dash +
  '" points="' +
  Array.from({ length: 581 }, (_, x) =>
    [30 + x, 110 - 90 * fn(x)].join(","),
  ).join(" ") +
  '"/>';
const env = (x) => Math.exp(-x / 310);
const chart =
  '<svg width="640" height="228" viewBox="0 0 640 228" xmlns="http://www.w3.org/2000/svg"><rect width="640" height="228" rx="12" fill="#eff6fc"/><path d="M30 20V201M30 110H610" stroke="#95a9c0"/>' +
  curve(env, "#0d9488", "6 6") +
  curve((x) => -env(x), "#0d9488", "6 6") +
  curve((x) => env(x) * Math.cos(x / 19), "#2154c9") +
  "</svg>";
const fixture =
  '<meta charset="utf-8"><title>Damped oscillations</title><main><article data-message-author-role="user">Why does a spring eventually stop bouncing?</article><article data-message-author-role="assistant"><h2>How damping changes motion</h2><p>Friction removes energy from the spring. Each swing is smaller than the last, even when the time between peaks stays the same.</p>' +
  eq +
  "<figure>" +
  chart +
  '<figcaption>The blue curve shows displacement. The dashed lines trace the shrinking amplitude.</figcaption></figure><p>After one time constant, the amplitude falls to about <strong>37% of its initial value</strong>.</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font:16px Arial"><div style="border-radius:12px;background:#153553;padding:18px;color:#b4d9ff">After one time constant<div style="font-size:24px;color:white;margin-top:6px;font-weight:bold">36.8% amplitude</div></div><div style="border-radius:12px;background:#0a504c;padding:18px;color:#a4ede3">After two time constants<div style="font-size:24px;color:white;margin-top:6px;font-weight:bold">13.5% amplitude</div></div></div></article></main>';

const requests = [];

try {
  await browser.route("https://**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "chatgpt.com" && url.pathname === "/c/test")
      return route.fulfill({
        contentType: "text/html",
        body: fixture.replace("<main>", layout + "<main>"),
      });
    if (
      url.hostname === "chatgpt.com" &&
      /^\/fonts\/KaTeX_[\w-]+\.woff2$/.test(url.pathname)
    )
      return route.fulfill({ path: "node_modules/katex/dist" + url.pathname });
    requests.push(url.href);
    return route.abort();
  });

  await page.goto("https://chatgpt.com/c/test");
  const pdf = page.getByRole("button", { name: "Export this response to PDF" });
  await pdf.waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.locator(".katex").hover();
  await page.waitForTimeout(350);
  await page.screenshot({ path: "docs/images/chat.png", fullPage: true });
  const [tab] = await Promise.all([browser.waitForEvent("page"), pdf.click()]);
  await tab.locator(".page-sheet .chat-card").first().waitFor();
  await tab.evaluate(() => document.fonts.ready);
  await tab.screenshot({ path: "docs/images/preview.png" });
  await tab.getByRole("button", { name: "Word", exact: true }).click();
  await tab.locator(".scope summary").click();
  await tab.getByText("Typography", { exact: true }).click();
  await tab
    .getByRole("separator", { name: "Settings panel width" })
    .press("Shift+ArrowRight");
  await tab
    .getByRole("separator", { name: "Settings panel width" })
    .press("Shift+ArrowRight");
  await tab.mouse.move(0, 0);
  await tab.waitForTimeout(300);
  await tab.screenshot({ path: "docs/images/word.png" });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
