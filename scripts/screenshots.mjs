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
let fixture =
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
  // Render a synthetic two-source interference intensity field as an embedded PNG.
  const field = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1240;
    canvas.height = 234;
    const ctx = canvas.getContext("2d");
    const pixels = ctx.createImageData(canvas.width, canvas.height);
    for (let y = 0; y < canvas.height; y++)
      for (let x = 0; x < canvas.width; x++) {
        const a = Math.hypot(x - 465, y - 117),
          b = Math.hypot(x - 775, y - 117);
        const intensity = (1 + Math.cos(((a - b) * Math.PI) / 22)) / 2;
        const v = intensity * Math.exp(-Math.abs(x - 620) / 520);
        pixels.data.set(
          [12 + 218 * v * v, 33 + 200 * v, 64 + 159 * Math.sqrt(v), 255],
          4 * (y * canvas.width + x),
        );
      }
    ctx.putImageData(pixels, 0, 0);
    return canvas.toDataURL();
  });
  const math = (tex) => katex.renderToString(tex, { displayMode: true });
  fixture = `<meta charset="utf-8"><title>Light and matter</title><main><article data-message-author-role="user">How do we describe light and matter?</article><article data-message-author-role="assistant">
  <h2>Quantum dynamics</h2>
  <p>The time-dependent Schr\u00f6dinger equation describes how a quantum state evolves.</p>
  ${math(String.raw`i\hbar\frac{\partial\Psi}{\partial t}=\left[-\frac{\hbar^2}{2m}\nabla^2+V\right]\Psi`)}
  <p>In a two-state basis, the Hamiltonian becomes a matrix.</p>
  ${math(String.raw`i\hbar\frac{d}{dt}\begin{bmatrix}c_1\\c_2\end{bmatrix}=\begin{bmatrix}E_1&V\\V^*&E_2\end{bmatrix}\begin{bmatrix}c_1\\c_2\end{bmatrix}`)}
  <figure><img alt="Simulated interference fringes" width="620" src="${field}"><figcaption>Two coherent sources. Bright fringes mark constructive interference.</figcaption></figure>
  <h2>Photosynthesis</h2><p>Light supplies energy for the net reaction below.</p>
  ${math(String.raw`6\mathrm{CO_2}+6\mathrm{H_2O}\xrightarrow{\text{light}}\mathrm{C_6H_{12}O_6}+6\mathrm{O_2}`)}
  <table><thead><tr><th>Element</th><th>Reactant atoms</th><th>Product atoms</th></tr></thead><tbody>${["Carbon", "Hydrogen", "Oxygen"].map((name, i) => `<tr><td>${name}</td><td>${6 * (i + 1)}</td><td>${6 * (i + 1)}</td></tr>`).join("")}</tbody></table></article></main>`;
  await page.reload();
  await pdf.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const [science] = await Promise.all([
    browser.waitForEvent("page"),
    pdf.click(),
  ]);
  await science.setViewportSize({ width: 1200, height: 1080 });
  await science.locator(".page-sheet table").waitFor();
  await science.evaluate(() => document.fonts.ready);
  await science.waitForTimeout(400);
  await science.screenshot({ path: "docs/images/science.png" });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
