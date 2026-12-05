import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("/usr/local/lib/node_modules/playwright");

mkdirSync("out", { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
const errors = [];
page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));

await page.goto("http://localhost:3100", { waitUntil: "domcontentloaded" });
await page.waitForSelector("text=Агенты", { timeout: 30000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: "out/01-home.png" });
console.log("HOME OK");

await page.locator("aside").getByText("Пилот").first().click();
await page.waitForTimeout(300);

const ta = page.locator("textarea").first();
await ta.fill("Включи авиарежим в настройках. Потом открой приложение Заметки, напиши заметку «Купить хлеб» и сохрани её.");
await page.waitForTimeout(200);
await page.locator("button.btn-accent").first().click();

await page.waitForSelector('[data-running="1"]', { timeout: 30000 });
console.log("RUN STARTED");
await page.waitForSelector('[data-running="0"]', { timeout: 300000 });
console.log("RUN FINISHED");
await page.waitForTimeout(800);
await page.screenshot({ path: "out/02-chat.png" });

const chatText = await page.evaluate(() => {
  const main = document.querySelector("main");
  return main ? main.innerText : "";
});
console.log("CHAT:", chatText.replace(/\s+/g, " ").slice(0, 700));

const details = await page.evaluate(() =>
  [...document.querySelectorAll("details")].map((d) => d.innerText.replace(/\s+/g, " ").slice(0, 220))
);
console.log("TOOLS:", JSON.stringify(details, null, 1));

const right = await page.evaluate(() => {
  const asides = [...document.querySelectorAll("aside")];
  return asides[1] ? asides[1].innerText.replace(/\s+/g, " ").slice(0, 500) : "";
});
console.log("RIGHT_PANEL:", right);
console.log("ERRORS:", JSON.stringify(errors.slice(0, 5)));
await browser.close();
