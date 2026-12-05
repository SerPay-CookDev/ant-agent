import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("/usr/local/lib/node_modules/playwright");

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const BASE = process.env.BASE ?? "http://localhost:3100";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
page.on("pageerror", (e) => log("PAGEERROR:", e.message));

const readMessages = () =>
  page.evaluate(() =>
    [...document.querySelectorAll("main .flex.gap-2\\.5")].map((n) => {
      const isUser = n.className.includes("justify-end");
      const txt = n.innerText.replace(/\s+/g, " ").trim();
      return { role: isUser ? "user" : "agent", txt };
    })
  );

const waitIdle = async (max = 60) => {
  for (let i = 0; i < max; i++) {
    await page.waitForTimeout(5000);
    const r = await page.evaluate(() => document.querySelector("[data-running]")?.getAttribute("data-running"));
    if (r === "0") return true;
  }
  return false;
};

await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForSelector("text=Агенты", { timeout: 30000 });
await page.waitForTimeout(1000);
log("LOADED");

// 1) Скаут: погода
await page.locator("aside").getByText("Скаут").first().click();
let ta = page.locator("textarea").first();
await ta.fill("Какая сейчас погода в Москве?");
await page.locator("button.btn-accent").first().click();
await page.waitForSelector('[data-running="1"]', { timeout: 30000 });
log("MSG1 sent");
await waitIdle();
log("MSG1 done");

// 2) Скаут активен, но просят про устройство -> ждём автопереключение
const activeBefore = await page.evaluate(() => {
  const rows = [...document.querySelectorAll("aside .group")];
  return rows.find((r) => r.className.includes("bg-panel2"))?.innerText.replace(/\s+/g, " ").slice(0, 40) ?? "?";
});
log("ACTIVE BEFORE:", activeBefore);

ta = page.locator("textarea").first();
await ta.fill("Включи авиарежим в настройках");
await page.locator("button.btn-accent").first().click();
await page.waitForSelector('[data-running="1"]', { timeout: 30000 });
log("MSG2 sent");
await waitIdle();
log("MSG2 done");

const before = await readMessages();
log("MESSAGES BEFORE RELOAD:", JSON.stringify(before.map((m) => m.role + ": " + m.txt.slice(0, 60)), null, 1));

// 3) перезагрузка страницы — главный тест
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForSelector("text=Агенты", { timeout: 30000 });
await page.waitForTimeout(2000);
const after = await readMessages();
log("MESSAGES AFTER RELOAD:", JSON.stringify(after.map((m) => m.role + ": " + m.txt.slice(0, 60)), null, 1));

const same = JSON.stringify(before) === JSON.stringify(after);
log("ORDER PRESERVED:", same);
const agents = [...new Set(before.filter((m) => m.role === "agent").map((m) => m.txt.split(" ")[0]))];
log("AGENTS THAT ANSWERED:", JSON.stringify(agents));
await page.screenshot({ path: "out/06-after-reload.png" });
await browser.close();
log("DONE");
