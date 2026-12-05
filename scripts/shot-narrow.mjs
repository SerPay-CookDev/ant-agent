import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("/usr/local/lib/node_modules/playwright");

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const browser = await chromium.launch();

const shot = async (w, h, name) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto(process.env.BASE ?? "http://localhost:3100", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Агенты", { timeout: 30000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: name });
  const visible = await page.evaluate(() => {
    const asides = [...document.querySelectorAll("aside")].map((a) => {
      const r = a.getBoundingClientRect();
      return Math.round(r.width);
    });
    return asides;
  });
  log(w + "px -> aside widths:", JSON.stringify(visible), "tabs:", await page.locator("header button").allTextContents());
  await page.close();
  return page;
};

await shot(900, 720, "out/10-narrow-900.png");
const page = await browser.newPage({ viewport: { width: 900, height: 720 } });
await page.goto(process.env.BASE ?? "http://localhost:3100", { waitUntil: "domcontentloaded" });
await page.waitForSelector("text=Агенты", { timeout: 30000 });
await page.waitForTimeout(1000);
const tab = (name) => page.locator("header button").filter({ hasText: name }).first();
await tab("Устройство").click();
await page.waitForTimeout(700);
await page.screenshot({ path: "out/11-narrow-device.png" });
log("device pane OK");
await tab("Агенты").click();
await page.waitForTimeout(500);
await page.screenshot({ path: "out/12-narrow-agents.png" });
log("agents pane OK");
await page.close();

await shot(1200, 800, "out/13-medium-1200.png");
await browser.close();
log("DONE");
