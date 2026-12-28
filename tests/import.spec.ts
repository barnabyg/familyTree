import { test, expect, upload } from "./fixture.ts";
import { demo } from "../src/demo.ts";
test("offline projects stay separate and remember selection", async ({ page, archive }) => {
  await upload(page, demo, "Vale.ged");
  const totals = page.locator(".counts dd");
  await expect(totals).toHaveText(["3", "1", "2", "4", "1"]);
  await upload(page, demo.replace("1 OBJE @M1@", "1 NOTE No portrait"), "Other.ged");
  await expect(totals.last()).toHaveText("0");
  await upload(page, demo, "Copy.ged");
  await expect(page.getByRole("status")).toContainText("Already imported");
  await expect(page.locator("h1")).toHaveText("Other.ged");
  await page.getByText("Reopen project").click();
  await expect(page.locator("h1")).toHaveText("Vale.ged");
  await archive.restart();
  await expect(page.locator("h1")).toHaveText("Vale.ged");
  await expect(page.locator("#library option")).toHaveCount(2);
  await page.locator("#library").selectOption({ index: 0 });
  await expect(totals.last()).toHaveText("0");
});
