import { readFile } from "node:fs/promises";
import { test, expect, upload } from "./fixture.ts";
import { demo } from "../src/demo.ts";

test("demo, recovery and search stay linked to the right project", async ({ page, archive }) => {
  await archive.restart(true);
  const search = page.getByRole("searchbox", { name: /Find a person/ });
  const details = page.getByRole("region", { name: "Person details" });
  await search.fill("Brooks");
  await page.getByRole("button", { name: /Clara/ }).click();
  await expect(details).toContainText("Leeds");
  await page.locator(".diagnostics summary").click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download original GEDCOM" }).click();
  const original = await readFile(await (await downloading).path());
  expect(original.equals(Buffer.from(demo))).toBe(true);
  await upload(
    page,
    demo.replaceAll("Clara", "Ada").replace("Leeds", "Bath").replace("@M1@\n", "@missing@\n"),
    "Second.ged",
  );
  await expect(search).toHaveValue("");
  await expect(page.locator(".diagnostics summary")).toContainText("1 broken link");
  await search.fill("Brooks");
  await page.getByRole("button", { name: /Ada/ }).click();
  await expect(details).toContainText("Bath");
  await expect(details).not.toContainText("Leeds");
  await upload(page, original, "Recovered.ged");
  await page.getByRole("button", { name: "Reopen project" }).click();
  await expect(page.locator("h1")).toHaveText("Vale family · Demo");
  await archive.restart(true);
  await expect(page.locator("#library option")).toHaveCount(2);
  await expect(details).toContainText("Leeds");
});
