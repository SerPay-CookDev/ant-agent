import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("/usr/local/lib/node_modules/playwright");

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
await page.goto("https://anthill-self.vercel.app", { waitUntil: "domcontentloaded" });
await page.waitForSelector("text=Агенты", { timeout: 30000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: "out/07-new-ui.png" });
log("SHOT new ui");

// пример из пустого состояния: клик -> ввод подставляется
await page.getByText("Включи авиарежим в настройках").first().click();
await page.waitForTimeout(600);
await page.screenshot({ path: "out/08-example.png" });
log("SHOT example, textarea:", await page.locator("textarea").first().inputValue());
log("ACTIVE:", await page.evaluate(() => {
  const rows = [...document.querySelectorAll("aside .group")];
  return rows.find((r) => r.className.includes("bg-panel2"))?.innerText.replace(/\s+/g, " ").slice(0, 40) ?? "?";
}));
await browser.close();
log("DONE");
