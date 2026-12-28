import { test, expect, upload } from "./fixture.ts";
import { header } from "../src/demo.ts";
test("rank claims, compare scopes and revisit a path", async ({ page, archive }) => {
  await archive.restart(true);
  await page.getByRole("button", { name: /Clara Vale.*1865/ }).click();
  const queue = page.getByRole("dialog");
  const open = page.getByRole("button", { name: "Research queue" });
  await open.click();
  const rows = queue.getByRole("listitem");
  await expect(rows.first()).toContainText("When and where was Arthur Vale born?");
  await expect(rows.nth(1)).toContainText("Was Arthur Vale a parent of Clara Vale?");
  await queue.getByLabel("Order").selectOption("Impact first");
  await expect(rows.first()).toContainText("Impact · 3");
  await rows.first().getByRole("button").click();
  await expect(queue).toContainText("Arthur Vale @I2@ · Edith Stone @I4@ · Walter Vale @I5@");
  await queue.getByText("Back to questions").click();
  await queue.getByLabel("Branch").selectOption("Outside ancestry");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("@I6@");
  await queue.getByLabel("Branch").selectOption({ label: "Via Arthur Vale @I2@" });
  await queue.getByLabel("Issue type").selectOption("Possible duplicate");
  await expect(rows).toHaveCount(1);
  await queue.getByLabel("Review state").selectOption("Resolved");
  await expect(rows).toHaveCount(0);
  await queue.getByLabel("Review state").selectOption("All states");
  await rows.first().getByRole("button").click();
  await expect(queue).toContainText("Clara Vale @I3@ → Arthur Vale @I2@ → Edith Stone @I4@");
  await queue.getByRole("button", { name: /View timeline.*@I4@/ }).click();
  await page.getByRole("button", { name: "Start here" }).click();
  await open.click();
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Tree only");
  await queue.getByLabel("Branch").selectOption("Whole project");
  await expect(queue.getByRole("button", { name: /Was Arthur Vale a parent/ })).toContainText(
    "Impact unknown",
  );
});
test("group overlapping problems once per claim even on a cycle", async ({ page, archive }) => {
  await archive.restart();
  await upload(
    page,
    header +
      `
0 @A@ INDI
1 NAME Anna
1 BIRT
2 DATE 1900
1 BIRT
2 DATE 1901
1 DEAT
2 DATE before the flood
0 @B@ INDI
1 NAME Ben
1 BIRT
2 DATE 1950
0 @F@ FAM
1 CHIL @A@
1 HUSB @B@
0 @G@ FAM
1 CHIL @B@
1 WIFE @A@
0 TRLR`,
  );
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Research queue" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("listitem")).toHaveCount(5);
    await dialog.getByRole("button", { name: /When did Anna die/ }).click();
    await expect(dialog).toContainText("Unknown date");
    await expect(dialog).toContainText("before the flood");
    await dialog.getByText("Back to questions").click();
    await dialog.getByRole("button", { name: /Was Ben a parent/ }).click();
    for (const value of [
      "Missing evidence",
      "Parent born after child",
      "Ancestry cycle",
      "Impact unknown",
    ])
      await expect(dialog).toContainText(value);
    await dialog.getByText("Close", { exact: true }).click();
  }
});
