import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "chromium", headless: true });
try {
  const page = await browser.newPage();
  for (const size of [16, 32, 48, 128]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>body{margin:0}</style><svg width="${size}" height="${size}" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
 <rect width="48" height="48" rx="12" fill="#243854"/>
 <path d="M13 8H27L36 17V38Q36 40 34 40H13Q11 40 11 38V10Q11 8 13 8Z" stroke="#d6e9ff" stroke-width="3" fill="none"/>
 <path d="M27 8V17H36" fill="none" stroke="#d6e9ff" stroke-width="3" stroke-linejoin="round"/>
 <path d="M17 25H26M23 21L28 25L23 29M17 34H29" stroke="#80d7ff" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
 </svg>`);
    await page.screenshot({
      omitBackground: true,
      path: "public/icon" + size + ".png",
    });
  }
} finally {
  await browser.close();
}
