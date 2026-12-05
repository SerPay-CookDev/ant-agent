import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("/usr/local/lib/node_modules/playwright");

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const BASE = process.env.BASE ?? "http://localhost:3100";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
page.on("pageerror", (e) => log("PAGEERROR:", e.message));

await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForSelector("text=Агенты", { timeout: 30000 });
await page.waitForTimeout(1200);

// выбираем Скаута (у него НЕТ скиллов экрана)
await page.locator("aside").getByText("Скаут").first().click();
await page.waitForTimeout(300);
const ta = page.locator("textarea").first();
await ta.fill("Включи авиарежим в настройках");
await page.locator("button.btn-accent").first().click();
await page.waitForSelector('[data-running="1"]', { timeout: 30000 });
log("SENT to Скаут");

for (let i = 0; i < 80; i++) {
  await page.waitForTimeout(5000);
  const r = await page.evaluate(() => document.querySelector("[data-running]")?.getAttribute("data-running"));
  if (i % 6 === 0) log("tick", i, "running=" + r);
  if (r === "0") {
    log("FINISHED at tick", i);
    break;
  }
}

await page.waitForTimeout(500);
const chat = await page.evaluate(() => document.querySelector("main")?.innerText.replace(/\s+/g, " ") ?? "");
log("CHAT:", chat.slice(0, 700));
const tools = await page.evaluate(() =>
  [...document.querySelectorAll("main details")].map((d) => d.innerText.replace(/\s+/g, " ").slice(0, 260))
);
log("TOOL BLOCKS:", JSON.stringify(tools, null, 1));
const right = await page.evaluate(() => {
  const a = [...document.querySelectorAll("aside")];
  return a[a.length - 1]?.innerText.replace(/\s+/g, " ").slice(0, 260) ?? "";
});
log("DEVICE:", right);
await page.screenshot({ path: "out/09-delegation.png" });
await browser.close();
log("DONE");
