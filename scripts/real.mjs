import { chromium, expect } from "@playwright/test";
import fs from "node:fs";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
p.setDefaultTimeout(12000);
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text().slice(0, 200));
});
p.on("request", (r) => {
  if (
    r.method() !== "GET" ||
    !r.url().startsWith("http://localhost:4173/") ||
    r.url().includes("?")
  )
    errors.push("unexpected request " + r.method());
});
const txt = (t) => p.getByText(t, { exact: true }).first(),
  click = (t) => txt(t).click(),
  btn = (t) => p.getByRole("button", { name: t, exact: true }).first(),
  nav = (t) => p.locator("aside").getByText(t, { exact: true }).click();
const fixture = (n) => "tests/fixtures/" + n + "_TEST_FIXTURE.";
async function upload(path, drop = false) {
  if (await txt("Import another file").isVisible())
    await click("Import another file");
  await txt("Browse files").waitFor();
  if (drop) {
    const dt = await p.evaluateHandle(
      ({ bytes, name }) => {
        const d = new DataTransfer();
        d.items.add(
          new File(
            [Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))],
            name,
          ),
        );
        return d;
      },
      {
        bytes: fs.readFileSync(path).toString("base64"),
        name: path.split("/").pop(),
      },
    );
    await p.locator(".drop").dispatchEvent("drop", { dataTransfer: dt });
  } else await p.locator("input[type=file]").setInputFiles(path);
  await txt("Map headers").last().waitFor();
  await p.locator(".preview").waitFor();
}
async function run() {
  await p.getByRole("button", { name: /Import \d+ rows/ }).click();
  await txt("Import issues").waitFor({ timeout: 60000 });
}
p.on("dialog", (d) => d.accept());
try {
  await p.goto("http://localhost:4173/#/import");
  await txt("Browse files").waitFor();
  await p.screenshot({ path: process.env.TEMP + "/geo-home.png" });
  await upload(process.argv[2]);
  await run();
  const totals = await p.locator(".cards h1").allTextContents();
  console.log("counts", totals);
  console.log(
    await p.evaluate(async () => {
      let db = await new Promise((r) => {
        let op = indexedDB.open("geoschema-v1");
        op.onsuccess = () => r(op.result);
      });
      let d = await new Promise((r) => {
        let op = db.transaction("data").objectStore("data").get("dataset");
        op.onsuccess = () => r(op.result);
      });
      return d.issues
        .filter((i) => i.code !== "INVALID_DATE")
        .map((i) => [i.rowIndex, i.code, i.message.slice(-35)])
        .slice(0, 10);
    }),
  );
  expect(totals.slice(3, 7)).toEqual(["5", "346", "9014", "342"]);
  await nav("Table Catalog");
  await p.locator("tbody .cell").first().waitFor();
  await nav("Column Explorer");
  await p.locator("tbody .cell").first().waitFor();
  await p.reload();
  await p.locator("tbody .cell").first().waitFor();
  console.log("restore OK");
  await click("Shared columns");
  await txt("All columns").waitFor();
  await p.getByPlaceholder("Search column names").fill("state_code");
  await expect(p.locator(".map-action")).toHaveCount(1);
  await p
    .locator("tr")
    .filter({ has: p.getByText("state_code", { exact: true }) })
    .locator(".map-action")
    .first()
    .click();
  await expect(p.locator(".layer-card")).toHaveCount(12);
  await expect(p.locator(".layer-card code")).toHaveText(
    Array(12).fill("state_code"),
  );
  await p.getByLabel("Search matching tables").fill("cg_ehv_line");
  await expect(p.locator(".layer-card")).toHaveCount(2);
  await p.locator(".layer-card").first().click();
  await expect(p.locator("tbody tr.active").first()).toContainText(
    "state_code",
  );
  await p.goBack();
  await p.getByLabel("Shared column", { exact: true }).selectOption("geom");
  await expect(p.locator(".layer-card")).toHaveCount(150);
  await click("Next");
  await click("Next");
  await expect(p.locator(".layer-card")).toHaveCount(40);
  console.log("Shared maps OK");
  expect(errors).toEqual([]);
} catch (e) {
  throw e;
} finally {
  console.log("errors", errors.slice(0, 5));
  await browser.close();
}
