// Independent feasibility probe. Only synthetic data is sent to local Chromium.
import { chromium } from "playwright";
import { zipSync, strToU8 } from "fflate";
import fs from "node:fs";
import { inflateSync } from "node:zlib";
fs.mkdirSync("artifacts", { recursive: true });
const office = "http://schemas.openxmlformats.org/officeDocument/2006";
const pkg = "http://schemas.openxmlformats.org/package/2006";
const matrix = [
  [1, 2],
  [3, 4],
]
  .map(
    (row) =>
      "<m:mr>" +
      row.map((n) => "<m:e><m:r><m:t>" + n + "</m:t></m:r></m:e>").join("") +
      "</m:mr>",
  )
  .join("");
const files = {
  "[Content_Types].xml": `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  "_rels/.rels": `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${office}/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  "word/document.xml": `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="${office}/math"><w:body><w:p><m:oMath><m:d><m:e><m:m>${matrix}</m:m></m:e></m:d></m:oMath></w:p></w:body></w:document>`,
};
fs.writeFileSync(
  "artifacts/probe.docx",
  zipSync(
    Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])),
  ),
);
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  const page = await browser.newPage();
  await page.setContent(
    '<svg width="400" height="145" viewBox="0 0 400 145"><path d="M20 10V120H390" stroke="#102040" fill="none"/><path d="M20 120Q60 10 185 20L380 20" stroke="#007b73" stroke-width="4" fill="none"/></svg>',
  );
  const pdf = (await page.pdf({ path: "artifacts/probe.pdf" })).toString(
    "latin1",
  );
  const streams = [...pdf.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)]
    .map((m) => inflateSync(Buffer.from(m[1], "latin1")).toString())
    .join("");
  console.log(streams);
  if (!streams.includes("380 20 l") || pdf.includes("/Subtype /Image"))
    throw Error("Expected vector paths without raster images");
} finally {
  await browser.close();
}
