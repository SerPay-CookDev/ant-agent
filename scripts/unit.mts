import { applyDeviceAction, defaultDevice, buildScreen } from "../lib/device/simulator";
import { extractToolCalls } from "../lib/skills/protocol";

let pass = 0;
let fail = 0;
const check = (name: string, cond: boolean, extra = "") => {
  if (cond) {
    pass += 1;
    console.log("  PASS " + name);
  } else {
    fail += 1;
    console.log("  FAIL " + name + " " + extra);
  }
};

console.log("— парсер вызовов инструментов —");
const formats = [
  ['<tool>{"name":"screen.tap","args":{"id":"s.wifi"}}</tool>', "screen.tap"],
  ['<tool name="screen.launch">{"app":"settings"}</tool>', "screen.launch"],
  ['```tool\n{"name":"calc.eval","args":{"expression":"2+2"}}\n```', "calc.eval"],
  ['{"tool":"memory.write","args":{"text":"hi"}}', "memory.write"]
];
for (const [rawText, expected] of formats) {
  const parsed = extractToolCalls(rawText);
  check(
    "формат: " + expected,
    parsed.calls.length === 1 && parsed.calls[0].name === expected,
    JSON.stringify(parsed.calls)
  );
}
check("шум вокруг вызова не ломает парсер", (() => {
  const p = extractToolCalls('Сначала сделаю.\n<tool>{"name":"screen.back","args":{}}</tool>\nГотово.');
  return p.calls.length === 1 && p.clean.includes("Сначала сделаю") && p.clean.includes("Готово");
})());

console.log("— симулятор устройства —");
let d = defaultDevice();
const read = applyDeviceAction(d, { type: "read" });
const elements = JSON.parse(read.message).elements as { id: string }[];
check("экран читается, есть иконка настроек", elements.some((e) => e.id === "app.settings"));

d = applyDeviceAction(d, { type: "launch", appId: "settings" }).state;
check("настройки открылись", d.screen === "settings");
check("в настройках есть переключатель авиарежима", buildScreen(d).elements.some((e) => e.id === "s.air"));
d = applyDeviceAction(d, { type: "tap", id: "s.air" }).state;
check("авиарежим включился", d.airplane === true);
check("статус-бар показывает авиарежим", buildScreen(d).elements.some((e) => e.id === "status.wifi" && e.text.includes("✈")));

d = applyDeviceAction(d, { type: "launch", appId: "notes" }).state;
d = applyDeviceAction(d, { type: "tap", id: "n.input" }).state;
d = applyDeviceAction(d, { type: "type", text: "Купить хлеб" }).state;
check("текст попал в поле ввода", d.draft === "Купить хлеб", d.draft);
d = applyDeviceAction(d, { type: "tap", id: "n.save" }).state;
check("заметка сохранилась", d.notes[0] === "Купить хлеб", JSON.stringify(d.notes));
check("поле ввода очистилось", d.draft === "");

d = applyDeviceAction(d, { type: "scroll", direction: "down" }).state;
check("прокрутка меняет позицию", d.scrollY === 120, String(d.scrollY));
d = applyDeviceAction(d, { type: "back" }).state;
check("кнопка «назад» вернула в настройки", d.screen === "settings", d.screen);

console.log("ИТОГ: " + pass + " passed, " + fail + " failed");
if (fail > 0) process.exit(1);
