import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { parse } from "../src/gedcom.ts";
import { safePlan } from "../src/repairs.ts";
import { verifySafeExport } from "../src/integrity.ts";
import { test, expect, upload } from "./fixture.ts";
import { header } from "../src/demo.ts";

const birth = "1 BIRT\n2 DATE 14 MAR 1900\n2 PLAC York, England\n2 SOUR @S1@\n3 PAGE 4";
const raw = birth
  .replace("14 MAR 1900", "March 14, 1900")
  .replace("York, England", "York,  England");
const tree = [
  header,
  "0 @I1@ INDI",
  "1 NAME Jo /Stone/",
  raw,
  raw,
  birth,
  birth.replace("PAGE 4", "PAGE 5"),
  "1 DEAT",
  "2 DATE 03/04/1980",
  "1 FAMC @F1@",
  "0 @F1@ FAM",
  "1 CHIL @I1@",
  "0 @S1@ SOUR",
  "1 TITL Register",
  "0 TRLR",
].join("\n");
const cleaned = tree.replace([raw, raw, ""].join("\n"), "");

test("the independent export check rejects lost evidence, links, people and changes in meaning", () => {
  const records = parse(Buffer.from(tree));
  const changes = safePlan(records).map((r) => r.change);
  verifySafeExport(records, changes, Buffer.from(cleaned));
  for (const bad of [
    cleaned.replace("PAGE 5", "PAGE 6"),
    cleaned.replace("1 CHIL @I1@\n", ""),
    cleaned.replace("@I1@", "@I2@"),
    cleaned.replace("03/04/1980", "3 APR 1980"),
  ]) {
    expect(() => verifySafeExport(records, changes, Buffer.from(bad))).toThrow(
      "Integrity check failed",
    );
  }
  const wrong = changes.map((c) =>
    c.after === "14 MAR 1900" ? { ...c, after: "14 MAR 1910" } : c,
  );
  expect(() =>
    verifySafeExport(records, wrong, Buffer.from(cleaned.replace("1900", "1910"))),
  ).toThrow("Integrity check failed");
});

test("one approval covers follow-up repeats, verified export, backup and undo", async ({
  page,
  archive,
}) => {
  await upload(page, tree);
  const panel = page.locator(".find-fix");
  const history = page.locator("article > .revisions");
  await panel.locator("summary").first().click();
  await expect(panel.locator(".safe-rules section")).toHaveCount(3);
  await expect(panel).toContainText("2 · Omit exact repeats");
  await expect(panel.getByRole("checkbox")).toHaveCount(0);
  await panel.getByRole("button", { name: "Fix all safe issues" }).click();
  await expect(panel).toContainText("Integrity checks passed · 4 changes");
  await expect(panel).toContainText("0 suggested fixes");
  await expect(history).toContainText("Version 1");
  await panel.locator("summary").first().click();
  await expect(panel.getByRole("button", { name: "Fix all safe issues" })).toHaveCount(0);
  async function download(name: string) {
    const wait = page.waitForEvent("download");
    await page.getByText(name, { exact: true }).click();
    return readFile(await (await wait).path());
  }
  await history.locator("summary").first().click();
  expect(await download("Download version 1")).toEqual(Buffer.from(cleaned));
  const buffer = await download("Download backup");
  const backup = JSON.parse(buffer.toString());
  expect(backup.version).toBe(4);
  expect(backup.project.history).toHaveLength(1);
  const restore = (content: Buffer) =>
    page.getByLabel("Restore backup").setInputFiles({
      name: "safe.hearth",
      mimeType: "application/octet-stream",
      buffer: content,
    });
  backup.project.history[0].changes.pop();
  backup.sha256 = createHash("sha256").update(JSON.stringify(backup.project)).digest("hex");
  await restore(Buffer.from(JSON.stringify(backup)));
  await expect(page.getByRole("alert")).toContainText("Invalid repair");
  await expect(page.locator("#library option")).toHaveCount(1);
  expect(await download("Download backup")).toEqual(buffer);
  await archive.freshLibrary();
  await restore(buffer);
  await expect(panel).toContainText("Integrity checks passed");
  await history.locator("summary").first().click();
  await history.getByText("Restore version 0").click();
  await page.getByLabel("Reason for restoring").fill("Undo batch");
  await page.getByText("Confirm restore").click();
  await expect(history).toContainText("Version 2");
  await history.locator("summary").first().click();
  expect(await download("Download version 2")).toEqual(Buffer.from(tree));
});
