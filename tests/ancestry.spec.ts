import { test, expect, upload } from "./fixture.ts";
import { header } from "../src/demo.ts";

test("follow each route to a shared ancestor and stop cycles only on the current path", async ({
  page,
  archive,
}) => {
  await archive.restart();
  await upload(
    page,
    `${header}
0 @C@ INDI
1 NAME Child
1 FAMC @F@
2 PEDI adopted
0 @A@ INDI
1 NAME Anne
0 @B@ INDI
1 NAME Ben
0 @G@ INDI
1 NAME Gale
1 BIRT
2 DATE 1750
0 @F@ FAM
1 WIFE @A@
1 HUSB @B@
1 CHIL @C@
2 _FREL Birth
0 @F2@ FAM
1 CHIL @A@
1 CHIL @B@
1 HUSB @G@
0 @F3@ FAM
1 CHIL @G@
1 WIFE @C@
1 HUSB @X@
0 TRLR`,
  );
  const tree = page.getByRole("region", { name: "Ancestry" });
  await expect(page.locator(".diagnostics summary")).toContainText("0 skipped tags");
  const path = tree.getByRole("navigation");
  await page.getByRole("searchbox").fill("Child");
  await expect(tree.getByRole("button", { name: /Ben/ })).toContainText("Birth");
  for (const parent of ["Anne", "Ben"]) {
    await tree.getByRole("button", { name: new RegExp(parent) }).click();
    const gale = tree.getByRole("button", { name: /Gale/ });
    await expect(gale).toContainText("Unknown");
    await gale.click();
    await expect(path).toContainText(parent);
    await expect(path).toContainText(parent === "Anne" ? "adopted" : "Birth");
    await expect(page.getByLabel("Timeline")).toContainText("1750");
    await expect(tree.getByRole("button", { name: /Cycle/ })).toBeDisabled();
    await expect(tree.getByRole("button", { name: /Missing person/ })).toBeDisabled();
    if (parent === "Anne") await path.getByRole("button", { name: /Child/ }).click();
  }
  await tree.getByRole("button", { name: "Start here" }).click();
  await expect(path).toHaveCount(0);
  await tree.getByRole("button", { name: /Child/ }).click();
  await expect(path).toContainText("Gale");
});
