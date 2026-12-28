import { test, expect, upload } from "./fixture.ts";
import { header } from "../src/demo.ts";

test("coverage uses shortest paths and distinct claims, with separate conflicts and unknowns", async ({
  page,
  archive,
}) => {
  await archive.restart();
  await upload(
    page,
    `${header}
0 @C@ INDI
1 NAME Chris
1 RESI
2 SOUR Census
1 BIRT
2 DATE 1900
1 BIRT
2 DATE 1902
2 SOUR Register
2 SOUR Register
0 @A@ INDI
1 NAME Anne
1 BIRT
2 DATE 1850
2 SOUR @S@
0 @B@ INDI
1 NAME Bert
0 @G@ INDI
1 NAME Gale
1 BIRT
2 DATE 1810
2 SOUR @missing@
0 @F@ FAM
1 CHIL @C@
2 _MREL birth
3 SOUR @S@
1 WIFE @A@
1 HUSB @B@
0 @F2@ FAM
1 CHIL @B@
1 WIFE @A@
1 HUSB @G@
0 @F3@ FAM
1 CHIL @A@
1 HUSB @G@
0 @F4@ FAM
1 CHIL @G@
1 WIFE @X@
0 @S@ SOUR
1 TITL Community Trees Index
0 TRLR`,
  );
  await page.getByText("Evidence coverage by generation").click();
  const coverage = page.locator(".coverage");
  await expect(coverage).toContainText("does not disprove");
  const generations = coverage.locator(".generation");
  await expect(generations).toHaveCount(3);
  const first = generations.first();
  const summary = first.locator("summary").first();
  await expect(summary).toContainText("Cited births · 1/1 · 0 unknown");
  await expect(summary).toContainText("Direct parent links · 1/2 · 0 unknown");
  await expect(summary).toContainText("Birth conflicts · 1");
  await summary.click();
  await expect(first.getByText("Tree only", { exact: true })).toBeVisible();
  await expect(first.getByText("Missing evidence", { exact: true })).toBeVisible();
  await first
    .getByText(/Register.*2 references/)
    .first()
    .click();
  await expect(first.getByText("Direct citation", { exact: true }).first()).toBeVisible();
  const second = generations.nth(1);
  await expect(second).toContainText("Cited births · 1/2 · 1 unknown");
  await expect(second).toContainText("Direct parent links · 0/3 · 0 unknown");
  const last = generations.last();
  await expect(last).toContainText("Cited births · 0/1 · 1 unknown");
  await expect(last).toContainText("Direct parent links · 0/1 · 1 unknown");
  await last.locator("summary").first().click();
  await expect(last.getByText(/Missing source/).first()).toBeVisible();
  await last
    .getByRole("button", { name: /Timeline.*Gale/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "Timeline" })).toBeFocused();
  const path = page.getByRole("navigation", { name: "Ancestry path" });
  await expect(path).toContainText("Chris");
  await expect(path).toContainText("Anne");
  await expect(page.getByLabel("Timeline")).toContainText("1810");
  await page.getByRole("button", { name: "Start here" }).click();
  await page.getByText("Evidence coverage by generation").click();
  await expect(generations).toHaveCount(1);
});
