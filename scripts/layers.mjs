import { chromium, expect } from "@playwright/test";
import { tmpdir } from "node:os";
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage({ viewport: { width: 1500, height: 900 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
p.setDefaultTimeout(9000);
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
try {
  await p.goto("http://localhost:" + (process.argv[3] || 5173) + "/#/import");
  await p.locator("input[type=file]").setInputFiles(process.argv[2]);
  await p.getByRole("button", { name: /Import \d+ rows/ }).click();
  await p.getByText("Import report", { exact: true }).first().waitFor();
  await p.locator('aside a[href*="visualizer"]').click();
  await expect(p.locator(".layer-table")).toHaveCount(346);
  await expect(p.locator(".layer-boundary")).toHaveCount(5);
  await p.waitForTimeout(600);
  await p.screenshot({ path: tmpdir() + "/layers.png" });
  const summary = async () =>
    Number(
      (await p.locator(".layer-map .heading small").innerText())
        .split("·")
        .at(-1)
        .trim()
        .split(" ")[0]
        .replaceAll(",", ""),
    );
  const all = await summary();
  await p.getByLabel("Draw every pair").check();
  await expect(p.locator("canvas.layer-lines")).toBeVisible();
  await p.getByLabel("Draw every pair").uncheck();
  await click("Same layer");
  const same = await summary();
  await click("Different layers");
  const different = await summary();
  console.log({ all, same, different });
  expect(same + different).toBe(all);
  expect([all, same, different]).toEqual([58228, 19314, 38914]);
  await click("All connections");
  await click("Collapse all");
  await expect(p.locator(".layer-table")).toHaveCount(0);
  await click("Expand all");
  await expect(p.locator(".layer-table")).toHaveCount(346);
  await p.getByLabel("Find table or layer").fill("cg_ehv_line");
  await p.getByLabel("Find table or layer").press("Enter");
  await p.locator(".layer-list button").first().click();
  await p.locator(".pair-detail code").first().waitFor();
  await p.waitForTimeout(300);
  await p.screenshot({ path: tmpdir() + "/pair.png" });
  await click("Fit all");
  await p.getByLabel("All shared columns").selectOption("state_code");
  await expect(p.locator(".layer-table")).toHaveCount(12);
  expect(await summary()).toBe(66);
  await p.waitForTimeout(350);
  await p.screenshot({ path: tmpdir() + "/subset.png" });
  await p.locator(".layer-table").first().click();
  await expect(p.locator(".layer-list button")).toHaveCount(11);
  await p.getByText("Custom canvas", { exact: true }).click();
  await p.getByText("Save layout", { exact: true }).waitFor();
  expect(errors).toEqual([]);
} finally {
  console.log(errors.slice(0, 3));
  await browser.close();
}
