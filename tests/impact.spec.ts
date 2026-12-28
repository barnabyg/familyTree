import { test, expect, upload } from "./fixture.ts";
import { header } from "../src/demo.ts";

const branches = `${header}
0 @C@ INDI
1 NAME Child
0 @A@ INDI
1 NAME Alice
0 @B@ INDI
1 NAME Bob
0 @X@ INDI
1 NAME Exclusive
0 @G@ INDI
1 NAME Shared
0 @F@ FAM
1 CHIL @C@
1 WIFE @A@
1 HUSB @B@
0 @G1@ FAM
1 CHIL @A@
1 WIFE @G@
1 HUSB @X@
0 @G2@ FAM
1 CHIL @B@
1 WIFE @G@
0 TRLR`;

test("measure only disconnected ancestors and reconsider alternate paths from a new start", async ({
  page,
  archive,
}) => {
  await archive.restart();
  await upload(page, branches);
  const impact = page.getByRole("region", { name: "Link impact" });
  const select = impact.getByRole("combobox");
  const result = impact.locator("[aria-live]");
  await select.selectOption({ index: 1 });
  await expect(result).toContainText("2 ancestors lost");
  await expect(result).toContainText("Alice @A@");
  await expect(result).toContainText("Exclusive @X@");
  await expect(result).not.toContainText("Shared");
  await select.selectOption({ index: 2 });
  await expect(result).toContainText("1 ancestor lost");
  await expect(result).toContainText("Bob @B@");
  const tree = page.getByRole("region", { name: "Ancestry" });
  await tree.getByRole("button", { name: /Alice/ }).click();
  await select.selectOption({ index: 1 });
  await expect(result).toContainText("0 ancestors lost");
  await tree.getByRole("button", { name: "Start here" }).click();
  await select.selectOption({ index: 1 });
  await expect(result).toContainText("1 ancestor lost");
  await expect(result).toContainText("Shared @G@");
  await tree.getByRole("button", { name: /Shared/ }).click();
  await expect(tree.getByRole("navigation")).toContainText("Alice");
});

test("a shared ancestor follows the chosen branch and retains known zero impact", async ({
  page,
  archive,
}) => {
  await archive.restart();
  await upload(page, branches);
  await page.getByRole("button", { name: "Research queue" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Branch").selectOption({ label: "Via Bob @B@" });
  const rows = dialog.getByRole("listitem");
  await expect(rows.nth(1)).toContainText("Impact · 0");
  await expect(rows.nth(2)).toContainText("Impact unknown");
  await dialog.getByRole("button", { name: /When and where was Shared/ }).click();
  await expect(dialog).toContainText("Child @C@ → Bob @B@ → Shared @G@");
  await dialog.getByRole("button", { name: /View timeline/ }).click();
  await expect(page.getByRole("navigation", { name: "Ancestry path" })).toContainText("Bob");
});

test("distinguish cycles and broken references from a known zero", async ({ page, archive }) => {
  await archive.restart();
  await upload(page, branches.replace("0 TRLR", "0 @F3@ FAM\n1 CHIL @G@\n1 WIFE @C@\n0 TRLR"));
  const impact = page.getByRole("region", { name: "Link impact" });
  await impact.getByRole("combobox").selectOption({ index: 1 });
  await expect(impact).toContainText("Impact unavailable · Cycle");
  await expect(impact).not.toContainText("0 ancestors lost");
  await upload(page, branches.replace("1 WIFE @A@", "1 WIFE @missing@"), "Missing.ged");
  await expect(page.locator("h1")).toHaveText("Missing.ged");
  await impact.getByRole("combobox").selectOption({ index: 1 });
  await expect(impact).toContainText("Impact unavailable · Missing");
});
