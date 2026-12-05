import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("/usr/local/lib/node_modules/playwright");

mkdirSync("out", { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
page.on("pageerror", (e) => log("PAGEERROR:", e.message));

const BASE = process.env.BASE ?? "http://localhost:3100";
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForSelector("text=Агенты", { timeout: 30000 });
await page.waitForTimeout(1000);
await page.screenshot({ path: "out/01-home.png" });
log("HOME OK");

await page.locator("aside").getByText("Пилот").first().click();
const ta = page.locator("textarea").first();
await ta.fill("Включи авиарежим в настройках.");
await page.locator("button.btn-accent").first().click();
log("SENT");

await page.waitForSelector('[data-running="1"]', { timeout: 30000 });
log("RUN STARTED");

for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(5000);
  const st = await page.evaluate(() => {
    const root = document.querySelector("[data-running]");
    const main = document.querySelector("main");
    return {
      running: root ? root.getAttribute("data-running") : "?",
      text: main ? main.innerText.replace(/\s+/g, " ").slice(-220) : ""
    };
  });
  log("tick", i, "running=" + st.running, "|", st.text);
  if (st.running === "0") break;
}

await page.waitForTimeout(500);
await page.screenshot({ path: "out/02-chat.png" });
const details = await page.evaluate(() =>
  [...document.querySelectorAll("details")].map((d) => d.innerText.replace(/\s+/g, " ").slice(0, 240))
);
log("TOOLS:", JSON.stringify(details, null, 1));
const right = await page.evaluate(() => {
  const a = [...document.querySelectorAll("aside")];
  return a[1] ? a[1].innerText.replace(/\s+/g, " ").slice(0, 300) : "";
});
log("RIGHT:", right);
await browser.close();
log("DONE");
