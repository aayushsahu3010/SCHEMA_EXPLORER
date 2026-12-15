import { chromium, expect } from "@playwright/test";
import * as X from "xlsx";
import fs from "node:fs";
import { tmpdir } from "node:os";
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage({ viewport: { width: 1500, height: 920 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
p.setDefaultTimeout(10000);
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const count = (n) => expect(p.locator(".layer-table")).toHaveCount(n);
async function save(name) {
  const [file] = await Promise.all([p.waitForEvent("download"), click(name)]);
  return file;
}
try {
  await p.goto("http://localhost:4173/#/import");
  await p.locator("input[type=file]").setInputFiles(process.argv[2]);
  await p.getByRole("button", { name: /Import \d+ rows/ }).click();
  await p.getByText("Import issues", { exact: true }).waitFor();
  await p.locator('aside a[href*="visualizer"]').click();
  await count(346);
  await click("Column report (346)");
  await p.screenshot({ path: tmpdir() + "/column-report.png" });
  console.log(await p.locator("dialog .tools").first().innerText());
  const full = await save("XLSX");
  const book = X.read(fs.readFileSync(await full.path()));
  const rows = X.utils.sheet_to_json(book.Sheets.Details);
  expect(X.utils.sheet_to_json(book.Sheets["Column groups"])).toHaveLength(
    1196,
  );
  expect(X.utils.sheet_to_json(book.Sheets["Included tables"])).toHaveLength(
    346,
  );
  console.log("export rows", rows.length);
  expect(
    rows.filter((r) => r.Match === "Exact name" && r.Column === "state_code"),
  ).toHaveLength(12);
  expect(
    rows.every((r) => String(r["Tables in report"]) === "346"),
  ).toBeTruthy();
  if (process.argv[3] && !fs.existsSync(process.argv[3]))
    await full.saveAs(process.argv[3]);
  await click("Close report");
  await click("Select tables");
  await p.getByLabel("Find table or layer").fill("cg_ehv_line");
  await click("Select matches (2)");
  await click("Show only selected");
  await count(2);
  await click("Column report (2)");
  await p.getByPlaceholder("Find column, table or type").fill("state_code");
  await p.locator(".report-item button").first().click();
  await expect(p.locator(".report-details strong")).toHaveCount(2);
  const csv = await save("CSV");
  expect(fs.readFileSync(await csv.path(), "utf8")).toContain("state_code");
  await p.keyboard.press("Escape");
  await click("Clear selection");
  await click("Select tables");
  await p.locator(".layer-table").first().click();
  await click("Hide selected");
  await count(1);
  await click("Restore all (345 hidden)");
  await count(346);
  await click("Select tables");
  await p
    .locator(".picker-group")
    .filter({ hasText: "master_layers2" })
    .locator("input")
    .check();
  await expect(p.locator(".marked")).toHaveCount(139);
  await click("Hide selected");
  await count(207);
  await click("Restore all (139 hidden)");
  await count(346);
  expect(errors).toEqual([]);
  console.log("Selection, filtering, hiding, restore and exports passed");
} finally {
  console.log(errors.slice(0, 3));
  await browser.close();
}
