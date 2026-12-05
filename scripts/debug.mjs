import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("/usr/local/lib/node_modules/playwright");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
const logs = [];
page.on("pageerror", (e) => logs.push("PAGEERROR: " + e.message + "\n" + (e.stack ?? "").slice(0, 400)));
page.on("console", (m) => logs.push("CONSOLE[" + m.type() + "]: " + m.text().slice(0, 300)));
page.on("requestfailed", (r) => logs.push("REQFAIL: " + r.url().slice(0, 120) + " " + (r.failure()?.errorText ?? "")));

await page.goto("http://localhost:3100", { waitUntil: "domcontentloaded" });
await page.waitForSelector("text=Агенты", { timeout: 30000 });
await page.waitForTimeout(1200);

const pilot = page.locator("text=Пилот").first();
console.log("pilot count:", await page.locator("text=Пилот").count());
await pilot.click();
await page.waitForTimeout(300);

const ta = page.locator("textarea").first();
await ta.fill("Включи авиарежим в настройках.");
await page.waitForTimeout(300);

const btn = page.locator("button.btn-accent").first();
console.log("send btn text:", await btn.innerText(), "disabled:", await btn.isDisabled());

await btn.click();
await page.waitForTimeout(4000);

console.log("after click btn text:", await btn.innerText());
const body = await page.evaluate(() => document.body.innerText.slice(0, 1200));
console.log("BODY:", body);
console.log("LOGS:", logs.slice(0, 20).join("\n---\n"));
await page.screenshot({ path: "out/03-debug.png" });
await browser.close();
