import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { header } from "../src/demo.ts";
import { test, expect, upload } from "./fixture.ts";
import { dateChoices } from "../src/dateChoices.ts";
import { parse } from "../src/gedcom.ts";

const sample = [
  header,
  "0 @I1@ INDI",
  "1 NAME Alice /Vale/",
  "1 BIRT",
  "2 DATE 1901",
  "2 SOUR @T@",
  "3 PAGE Entry 99",
  "1 BIRT",
  "2 DATE 3 MAR 1900",
  "2 SOUR @B@",
  "3 PAGE Folio 12",
  "1 DEAT",
  "2 DATE 1970",
  "2 SOUR @D@",
  "3 QUAY 3",
  "1 DEAT",
  "2 DATE 1969",
  "2 SOUR @T@",
  "0 @B@ SOUR",
  "1 TITL Town Birth Register",
  "0 @D@ SOUR",
  "1 TITL Original certificate",
  "0 @T@ SOUR",
  "1 TITL Family Tree",
  "0 TRLR",
].join("\r\n");

test("hold ties, shared sources, uncertain dates, weak evidence and prior judgements", () => {
  function birth(input: string, protectedIds: string[] = []) {
    return dateChoices(parse(Buffer.from(input)), protectedIds).find((c) =>
      c.label.endsWith("Birth"),
    );
  }
  expect(birth(sample)?.change?.after).toContain("Folio 12");
  for (const input of [
    sample.replace("Family Tree", "County Birth Certificate"),
    sample.replace("Family Tree", "Town Birth Register"),
    sample.replace("@T@", "@B@"),
    sample.replace("1901", "03/04/1901\n1 BIRT\n2 DATE 1901"),
    sample.replace("Town Birth Register", "FreeBMD Birth Index"),
    sample.replace("Town Birth Register", "Census"),
    sample.replace("Folio 12", "Folio 12\n3 QUAY 0"),
    sample.replace("1901", "1988"),
    sample.replace("2 SOUR @B@", "2 SOUR @missing@"),
    sample
      .replace("Town Birth Register", "Town Birth Index")
      .replace("Folio 12", "Folio 12\n2 SOUR @B@\n3 PAGE Another page"),
  ]) {
    expect(birth(input)?.change).toBeUndefined();
  }
  expect(birth(sample, [JSON.stringify(["birth", "@I1@"])])?.hold).toContain("Saved research");
  const supported = sample
    .replace("Town Birth Register", "Town Birth Index")
    .replace("Folio 12", "Folio 12\n2 SOUR @C@")
    .replace("0 TRLR", "0 @C@ SOUR\n1 TITL 1910 Census\n0 TRLR");
  expect(birth(supported)?.change?.after).toContain("1910 Census");
});

test("prefer supported dates in one revision and preserve both claims across export, backup and undo", async ({
  page,
  archive,
}) => {
  await upload(page, sample);
  const panel = page.locator(".find-fix");
  const history = page.locator("article > .revisions");
  const results = page.locator(".results");
  await panel.locator("summary").first().click();
  const conflicts = page.getByRole("region", { name: "Date conflicts" });
  await conflicts.getByText(/Birth · Prefer 3 MAR 1900/).click();
  await expect(conflicts).toContainText("Town Birth Register Folio 12");
  await expect(conflicts).toContainText("Family Tree Entry 99");
  await conflicts.getByText(/Death · Prefer 1970/).click();
  await expect(conflicts).toContainText("QUAY 3");
  const birth = conflicts.getByRole("checkbox", { name: /Birth/ });
  await birth.uncheck();
  await expect(
    conflicts.getByRole("button", { name: "Resolve supported dates (1)" }),
  ).toBeEnabled();
  await birth.check();
  await conflicts.getByRole("button", { name: "Resolve supported dates (2)" }).click();
  await expect(panel).toContainText("2 preferred dates saved");
  await expect(results).toContainText("b. 3 MAR 1900 · d. 1970");
  await expect(results).not.toContainText("1969");
  const timeline = page.getByRole("list", { name: "Timeline" });
  await expect(timeline).toContainText("1901");
  await expect(timeline).toContainText("1969");
  await expect(timeline.getByText("Alternative date retained")).toHaveCount(2);
  await archive.restart();
  await expect(panel).toContainText("0 people to review");
  await history.locator("summary").first().click();
  await expect(history).toContainText("Folio 12");
  async function download(name: string) {
    const wait = page.waitForEvent("download");
    await page.getByText(name, { exact: true }).click();
    return readFile(await (await wait).path());
  }
  const exported = await download("Download version 1");
  expect(exported.toString().replaceAll("2 _HEARTH_PREF Y\r\n", "")).toEqual(sample);
  expect(await download("Download version 0")).toEqual(Buffer.from(sample));
  const buffer = await download("Download backup");
  const saved = JSON.parse(buffer.toString());
  expect(saved.version).toBe(6);
  saved.project.history[0].changes[0].after = "False conclusion";
  saved.sha256 = createHash("sha256").update(JSON.stringify(saved.project)).digest("hex");
  async function restore(content: Buffer) {
    await page.getByLabel("Restore backup").setInputFiles({
      name: "dates.hearth",
      mimeType: "application/octet-stream",
      buffer: content,
    });
  }
  const legacy = JSON.parse(buffer.toString());
  legacy.version = 5;
  delete legacy.project.trust;
  delete legacy.project.documents;
  delete legacy.project.history[0].trust;
  legacy.sha256 = createHash("sha256").update(JSON.stringify(legacy.project)).digest("hex");
  await archive.freshLibrary();
  await restore(Buffer.from(JSON.stringify(legacy)));
  await expect(results).toContainText("b. 3 MAR 1900 · d. 1970");
  await archive.freshLibrary();
  await restore(Buffer.from(JSON.stringify(saved)));
  await expect(page.getByRole("alert")).toContainText("Invalid repair");
  await restore(buffer);
  await expect(results).toContainText("b. 3 MAR 1900 · d. 1970");
  await history.locator("summary").first().click();
  await history.getByText("Restore version 0").click();
  await page.getByLabel("Reason for restoring").fill("Reassess evidence");
  await page.getByText("Confirm restore").click();
  await expect(results).toContainText("1969");
  await expect(panel).toContainText("1 person to review");
  await history.locator("summary").first().click();
  expect(await download("Download version 2")).toEqual(Buffer.from(sample));
  await upload(page, exported, "Choices.ged");
  await expect(results).toContainText("b. 3 MAR 1900 · d. 1970");
});
