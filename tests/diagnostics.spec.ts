import { readFile } from "node:fs/promises";
import { test, expect, upload } from "./fixture.ts";
import { demo, header } from "../src/demo.ts";

test("keep usable records, report problems and recover untouched bytes", async ({
  page,
  archive,
}) => {
  const original = Buffer.from(
    "\uFEFF" +
      `${header}
0 @P1@ INDI
1 NAME Ján /Parry/
1 NOTE École
2 CONT <img src="https://example.invalid/pixel">
2 CONC à Lyon
1 _VENDOR <script>window.alert(1)</script>
1 OBJE @M1@
1 FAMC @F9@
1 BIRT
2 SOUR @M1@
0 @M1@ OBJE
1 FILE https://example.invalid/missing.jpg
0 TRLR
`.replaceAll("\n", "\r\n"),
  );
  await upload(page, original);
  await expect(page.locator(".counts dd")).toHaveText(["1", "0", "0", "1", "1"]);
  await archive.restart();
  const report = page.locator(".diagnostics");
  await report.locator("summary").click();
  await expect(report).toContainText("@P1@ / FAMC → @F9@");
  await expect(report).toContainText("@P1@ / BIRT / SOUR → @M1@");
  await expect(report).toContainText("_VENDOR · @P1@");
  await expect(report).toContainText("@P1@ / OBJE → @M1@");
  await expect(report).toContainText("No documents were downloaded");
  await expect(report.locator("img,script")).toHaveCount(0);
  await expect(report.getByRole("link")).toHaveCount(1);
  const download = page.waitForEvent("download");
  await report.getByRole("link", { name: "Download original GEDCOM" }).click();
  expect(await readFile(await (await download).path())).toEqual(original);
});
test("invalid imports leave the saved project and selection intact", async ({ page, archive }) => {
  await upload(page, demo, "First.ged");
  await expect(page.locator("h1")).toHaveText("First.ged");
  const cases: [string | Buffer, RegExp][] = [
    [Buffer.from([255]), /UTF-8/],
    [demo.replace("5.5.1", "7.0"), /5\.5\.1/],
    [demo.replace("0 TRLR", ""), /complete/],
    [demo.replace("1 NAME", "3 NAME"), /line/],
    [demo.replace("@I2@", "@I1@"), /repeated identifier/],
    [`${demo}0 TRLR`, /structure/],
  ];
  for (const [bad, expected] of cases) {
    await upload(page, bad);
    await expect(page.getByRole("alert")).toHaveText(expected);
    await expect(page.locator("h1")).toHaveText("First.ged");
  }
  await archive.restart();
  await expect(page.locator("#library option")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveText("First.ged");
});
