import { chromium, expect } from "@playwright/test";
import fs from "node:fs";
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
p.setDefaultTimeout(15000);
const errors = [];
p.on("requestfailed", (r) => console.log("failed", r.url().split("#")[0]));
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text().slice(0, 160));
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
  nav = (t) => p.locator("aside").getByText(t, { exact: true }).click(),
  wait = (t) => txt(t).waitFor(),
  loc = (s) => p.locator(s).first();
async function upload(name, ext = "xlsx", drop = false) {
  const path = "tests/fixtures/" + name + "_TEST_FIXTURE." + ext;
  if (await txt("Import another file").isVisible())
    await click("Import another file");
  await wait("Browse files");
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
  await loc(".preview").waitFor({ timeout: 60000 });
  if (ext === "csv") {
    await p.locator(".cards select").nth(0).selectOption("namespace_custom");
    await p.locator(".cards select").nth(1).selectOption("relation_custom");
  }
  if (name === "multi_sheet")
    expect(await loc("main select").inputValue()).toBe("1");
  await p.getByRole("button", { name: /Import \d+ rows/ }).click();
  await txt("Import issues").waitFor({ timeout: 60000 });
  console.log(
    name,
    ext,
    drop,
    (await p.locator(".cards h1").allTextContents()).join(","),
  );
}
p.on("dialog", (d) => d.accept());
async function download(name) {
  const [file] = await Promise.all([p.waitForEvent("download"), click(name)]);
  console.log(file.suggestedFilename(), fs.statSync(await file.path()).size);
}
try {
  await p.goto("http://localhost:4173/");
  await wait("Browse files");
  if (!process.argv[2]) {
    for (const drop of [true, false]) {
      await upload("small_valid", "xls", drop);
      await upload("renamed_headers", "csv", drop);
      await upload("multi_sheet", "xlsx", drop);
    }
    await upload("edge_cases");
    await click("Export CSV");
    await click("a.broken");
    await p.locator("main").getByText("Overview", { exact: true }).click();
    await p
      .getByText(/Not available/)
      .first()
      .waitFor();
    await click("Raw Metadata");
    await loc("main [role=alert]").waitFor();
    await nav("Table Catalog");
    await click("encoded");
    await p
      .getByRole("button", { name: "Columns", exact: true })
      .first()
      .click();
    await p
      .getByRole("button", { name: /custom/ })
      .first()
      .waitFor();
    await click("Raw Metadata");
    await p.locator(".raw").getByText("Expand all").click();
    await wait("custom");
    console.log("missing values, parse warning and custom properties");
    await nav("Schema Visualizer");
    await click("Custom canvas");
    for (const id of ["a.encoded", "area_0.layer_0"])
      await p.getByLabel("Add table", { exact: true }).selectOption(id);
    await loc(".react-flow__edge").waitFor();
    console.log("explicit FK");
    await nav("Import Metadata");
    await wait("Import another file");
  }
  if (process.argv[2] === "large" || !process.argv[2]) {
    const start = Date.now();
    await upload("large_synthetic");
    await nav("Column Explorer");
    await loc(".cell").waitFor({ timeout: 60000 });
    console.log("large ms", Date.now() - start);
    const t = Date.now();
    await p.reload();
    await loc(".cell").waitFor({ timeout: 60000 });
    console.log("restore columns ms", Date.now() - t);
    await nav("Import Metadata");
    await wait("Import another file");
  }
  await upload("small_valid");
  await click("Open overview →");
  await loc(".recharts-bar-rectangle path").click();
  await wait("Clear all");
  await click("Clear all");
  await p.getByPlaceholder("Search tables and columns").fill("unique_3");
  await wait("1 results");
  await click("Clear all");
  await wait("10 results");
  console.log("chart and catalog");
  await click("Card view");
  await loc("main section a").waitFor();
  await click("List view");
  await nav("Column Explorer");
  await click("Shared columns");
  await wait("Different types");
  await nav("Table Catalog");
  await p.locator("tbody input").nth(0).check();
  await p.locator("tbody input").nth(1).check();
  await click("Compare");
  await wait("Common · ⚠ Type difference");
  await wait("Unique");
  await wait("Common");
  await click("Back to catalog");
  await click("Add to canvas");
  await loc(".diagram").waitFor();
  await p.waitForTimeout(700);
  expect(await p.locator(".react-flow__edge").count()).toBe(0);
  for (const v of ["Grid", "Hierarchy", "Schema", "Reset"]) await click(v);
  await p.getByPlaceholder("Find node").fill("layer_0");
  await loc(".chosen").waitFor();
  await loc(".react-flow__minimap").waitFor();
  await click("Fullscreen");
  await click("Fullscreen");
  await p.waitForTimeout(500);
  const box = await loc(".diagram").boundingBox();
  await p.mouse.move(box.x + 25, box.y + 12);
  await p.mouse.down();
  await p.mouse.move(box.x + 100, box.y + 60, { steps: 8 });
  await p.mouse.up();
  const pane = await loc(".react-flow__pane").boundingBox();
  await p.mouse.move(pane.x + 20, pane.y + 20);
  await p.mouse.down();
  await p.mouse.move(pane.x + 65, pane.y + 40, { steps: 5 });
  await p.mouse.up();
  await loc(".react-flow__controls-zoomout").click();
  await p.waitForTimeout(400);
  await loc(".react-flow__controls-zoomin").click();
  await loc(".react-flow__controls-fitview").click();
  await click("Save layout");
  await p.getByText(/Layout saved/).waitFor();
  await download("PNG");
  await download("SVG");
  await p.reload();
  await loc(".diagram").waitFor();
  await p.getByLabel("Remove area_0.layer_0", { exact: true }).click();
  await expect(p.locator(".diagram")).toHaveCount(1);
  console.log("canvas OK");
  await nav("Schema Explorer");
  const split = await loc(".split").boundingBox();
  await p.mouse.move(split.x + 2, split.y + 100);
  await p.mouse.down();
  await p.mouse.move(split.x + 85, split.y + 100, { steps: 6 });
  await p.mouse.up();
  await p.waitForTimeout(300);
  const width = await loc(".tree").evaluate((x) => x.clientWidth);
  await p.getByPlaceholder("Search tree  /").fill("unique_3");
  await loc("mark").waitFor();
  await loc("mark").click();
  await wait("Data dictionary");
  await p.locator("main").getByText("Overview", { exact: true }).click();
  await wait("Geometry columns");
  await click("Spatial");
  await wait("Illustration of the geometry type. Not actual data.");
  await click("Raw Metadata");
  await wait("Original row");
  await p.getByRole("button", { name: "Columns", exact: true }).first().click();
  await loc("tbody .cell").waitFor();
  await p.getByPlaceholder("Search schemas, tables, columns…").fill("unique_5");
  await loc(".search .popup a").waitFor();
  await p.keyboard.press("Enter");
  await wait("area_1.layer_5");
  console.log("tree global inspector");
  await p.getByLabel("Toggle theme").click();
  await p.waitForTimeout(400);
  console.log("panel", await loc(".tree").evaluate((x) => x.clientWidth));
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await p.context().setOffline(true);
  await p.reload();
  await wait("Data dictionary");
  expect(
    Math.abs((await loc(".tree").evaluate((x) => x.clientWidth)) - width),
  ).toBeLessThan(3);
  await nav("Table Catalog");
  await wait("10 results");
  await loc(".heading summary").click();
  await download("xlsx".toUpperCase());
  console.log("offline", await p.locator("html").getAttribute("class"));
  await nav("Settings");
  await click("Clear all local data");
  await wait("Browse files");
  console.log(
    "remaining",
    await p.evaluate(async () => [
      await indexedDB.databases(),
      await caches.keys(),
      localStorage.length,
    ]),
  );
  expect(errors).toEqual([]);
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(0, 650));
  throw e;
} finally {
  console.log("errors", errors.slice(0, 5));
  await browser.close();
}
