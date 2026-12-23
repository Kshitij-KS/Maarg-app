/**
 * Take the README pictures. Start the site first (npm run build && npm start), then:
 *   npm run screenshots:readme
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs/images");
const base = process.env.README_SHOT_BASE_URL ?? "http://127.0.0.1:3000";
const trip = "?care=c_section&place=Madhepura%2C+Bihar&at=25.92,86.79";

await mkdir(out, { recursive: true });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, reducedMotion: "reduce",
  });
  const page = await context.newPage();
  for (const [name, url] of [["ask", "/"], ["results", `/search${trip}`], ["evidence", `/audit/F00002${trip}`]]) {
    await page.goto(base + url, { waitUntil: "networkidle" });
    // The street map fades in after the page is ready.
    await page.waitForTimeout(3500);
    await page.screenshot({ path: path.join(out, `${name}.png`) });
  }
} finally {
  await browser.close();
}
