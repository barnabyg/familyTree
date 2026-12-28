import { test, expect, upload } from "./fixture.ts";
import { header } from "../src/demo.ts";

test("compare corroborated records once per pair and preserve both timelines after restart", async ({
  page,
  archive,
}) => {
  await upload(
    page,
    `${header}
0 @A@ INDI
1 NAME Léa /Hill/
1 NAME Lea /Wood/
1 BIRT
2 DATE ABT 1840
2 PLAC York
1 RESI
2 DATE 1860
2 PLAC Leeds
0 @B@ INDI
1 NAME lea   /HILL/
1 NAME Lea /Wood/
1 BIRT
2 DATE 1839
2 PLAC YORK
1 BIRT
2 DATE 1841
2 PLAC York
1 OCCU Potter
0 @C@ INDI
1 NAME Lea /Hill/
1 BIRT
2 DATE 1839
2 PLAC Bristol
0 @D@ INDI
1 NAME Lea /Hill/
1 BIRT
2 DATE 1843
2 PLAC York
0 @E@ INDI
1 NAME Lea /Hill/
1 BIRT
2 DATE Springtime
2 PLAC York
0 @F@ INDI
1 NAME Leah /Hill/
1 BIRT
2 DATE 1839
2 PLAC York
0 TRLR`,
  );
  for (const run of [1, 2]) {
    if (run === 2) await archive.restart();
    await page.getByText("Possible duplicates · 1").click();
    await page.getByRole("button", { name: /@A@ and @B@/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Matching names · Léa Hill / lea HILL");
    await expect(dialog).toContainText("Overlapping births · ABT 1840 / 1839");
    await expect(dialog).toContainText("Shared birthplace · York");
    await expect(dialog.getByRole("region", { name: "@A@" }).getByLabel("Timeline")).toContainText(
      "Leeds",
    );
    await expect(dialog.getByRole("region", { name: "@B@" }).getByLabel("Timeline")).toContainText(
      "Potter",
    );
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(page.getByLabel("Find a person")).toBeVisible();
    await expect(page.locator(".counts dd").first()).toHaveText("6");
  }
});

test("corroborate through a shared relative record and ignore unrelated namesakes", async ({
  page,
  archive,
}) => {
  await archive.restart();
  await upload(
    page,
    `${header}
0 @A@ INDI
1 NAME Jack /Reed/
1 BIRT
2 DATE BET 1870 AND 1872
0 @B@ INDI
1 NAME Jack /Reed/
1 BIRT
2 DATE 1872
0 @C@ INDI
1 NAME Jack /Reed/
1 BIRT
2 DATE 1872
0 @P@ INDI
1 NAME Alice /Reed/
0 @Q@ INDI
1 NAME Alice /Reed/
0 @F1@ FAM
1 WIFE @P@
1 CHIL @A@
0 @F2@ FAM
1 WIFE @P@
1 CHIL @B@
0 @F3@ FAM
1 WIFE @Q@
1 CHIL @C@
0 TRLR`,
  );
  await page.getByText("Possible duplicates · 1").click();
  await page.getByRole("button", { name: /@A@ and @B@/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Shared relative · Alice Reed @P@");
});
