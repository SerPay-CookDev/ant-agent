import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("/usr/local/lib/node_modules/playwright");

mkdirSync("out", { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
page.on("pageerror", (e) => log("PAGEERROR:", e.message));

await page.goto("http://localhost:3100", { waitUntil: "domcontentloaded" });
await page.waitForSelector("text=Агенты", { timeout: 30000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: "out/01-home.png" });
log("HOME OK");

// вкладка «Коннекторы» и «Настройки» — для витрины
await page.getByRole("button", { name: "Коннекторы" }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: "out/04-connectors.png" });
await page.getByRole("button", { name: "Настройки" }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: "out/05-settings.png" });
await page.getByRole("button", { name: "Устройство" }).click();
await page.waitForTimeout(300);

// агент «Пилот» управляет экраном
await page.locator("aside").getByText("Пилот").first().click();
const ta = page.locator("textarea").first();
await ta.fill("Включи авиарежим в настройках и открой заметки.");
await page.locator("button.btn-accent").first().click();
await page.waitForSelector('[data-running="1"]', { timeout: 30000 });
log("RUN STARTED");

for (let i = 0; i < 60; i++) {
  await page.waitForTimeout(5000);
  const running = await page.evaluate(() => {
    const root = document.querySelector("[data-running]");
    return root ? root.getAttribute("data-running") : "1";
  });
  if (i % 4 === 0) log("tick", i, "running=" + running);
  if (running === "0") {
    log("RUN FINISHED at tick", i);
    break;
  }
}

await page.waitForTimeout(600);
await page.screenshot({ path: "out/02-chat.png" });
const chat = await page.evaluate(() => document.querySelector("main")?.innerText.replace(/\s+/g, " ").slice(0, 400) ?? "");
const right = await page.evaluate(() => {
  const a = [...document.querySelectorAll("aside")];
  return a[1]?.innerText.replace(/\s+/g, " ").slice(0, 320) ?? "";
});
log("CHAT:", chat);
log("RIGHT:", right);
await browser.close();
log("DONE");
