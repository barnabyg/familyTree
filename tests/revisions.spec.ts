import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { demo } from "../src/demo.ts";
import { test, expect, upload } from "./fixture.ts";

test("research from an intermediate version survives a rollback and backup", async ({
  page,
  archive,
}) => {
  await upload(page, demo.replace("DATE 1839", "DATE 1837"));
  const history = page.locator(".revisions").first();
  const arthur = page.getByRole("button", { name: /Arthur Vale.*1837/ }).first();
  await arthur.click();
  await page.getByText("Edit birth or death details").click();
  await page.getByLabel("New value").fill("1839");
  await page.getByLabel("Reason for correction").fill("Alternative reading");
  await page.getByText("Save revision").click();
  await expect(history).toContainText("Version 1");
  await page.getByRole("button", { name: "Research queue" }).click();
  const question = page.getByRole("button", { name: /When and where was Arthur/ });
  await question.click();
  await page.getByText("Defer question").click();
  await expect(page.getByRole("region", { name: "Your review" })).toContainText("Deferred");
  await page.getByRole("dialog").getByText("Close", { exact: true }).click();
  async function revert(target: number, version: number) {
    await history.locator("summary").first().click();
    await page.getByLabel("Compare from").selectOption(String(target));
    await page.getByText(`Restore version ${target}`).click();
    await page.getByLabel("Reason for restoring").fill("Revisit the record");
    await page.getByText("Confirm restore").click();
    await expect(history).toContainText(`Version ${version}`);
  }
  await revert(0, 2);
  const download = page.waitForEvent("download");
  await page.getByText("Download backup").click();
  const buffer = await readFile(await (await download).path());
  await archive.freshLibrary();
  await page
    .getByLabel("Restore backup")
    .setInputFiles({ name: "copy.hearth", mimeType: "application/octet-stream", buffer });
  await expect(history).toContainText("Version 2");
  await revert(1, 3);
  await arthur.click();
  await expect(arthur).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Research queue" }).press("Enter");
  const queue = page.getByRole("dialog", { name: "Research queue" });
  await expect(queue.getByRole("heading", { name: /Starting from Arthur Vale/ })).toBeVisible();
  await page.getByLabel("Review state").selectOption("Deferred");
  await expect(question).toBeVisible();
});

test("compare, restore and recover exact GEDCOM versions without overwriting later work", async ({
  page,
  archive,
}) => {
  const mixed = demo.replaceAll("\n", "\r\n").replace("1 BIRT", "\n1 BIRT");
  const source = `\uFEFF${mixed}`;
  await upload(page, source);
  const history = page.locator(".revisions").first();
  async function download(name: string) {
    const waiting = page.waitForEvent("download");
    await page.getByText(name, { exact: true }).click();
    return readFile(await (await waiting).path());
  }
  async function edit(index: number, value: string, reason: string) {
    await page.getByText("Edit birth or death details").click();
    await page.getByLabel("Recorded field").selectOption({ index });
    await page.getByLabel("New value").fill(value);
    await expect(page.getByText("Save revision")).toBeDisabled();
    await page.getByLabel("Reason for correction").fill(reason);
    await page.getByText("Save revision").click();
    await expect(history).toContainText(reason);
  }
  await edit(0, "1841", "Baptism register");
  await edit(1, "Évreux", "Parish record");
  await archive.restart();
  await history.locator("summary").first().click();
  await page.getByLabel("Compare from").selectOption("0");
  await expect(history.locator(":scope > .changes ins")).toHaveText(["1841", "Évreux"]);
  const first = source.replace("ABT 1840", "1841");
  expect(await download("Download version 1")).toEqual(Buffer.from(first));
  await page.getByText("Restore version 0").click();
  await page.getByLabel("Reason for restoring").fill("Check the originals");
  await page.getByText("Confirm restore").click();
  await expect(history).toContainText("Version 3");
  const buffer = await download("Download backup");
  const saved = JSON.parse(buffer.toString());
  expect(saved.version).toBe(2);
  saved.project.history[0].changes[0].after = "1900\n0 TRLR";
  saved.sha256 = createHash("sha256").update(JSON.stringify(saved.project)).digest("hex");
  const restore = (content: Buffer) =>
    page.getByLabel("Restore backup").setInputFiles({
      name: "archive.hearth",
      mimeType: "application/octet-stream",
      buffer: content,
    });
  await restore(Buffer.from(JSON.stringify(saved)));
  await expect(page.getByRole("alert")).toContainText("Invalid edit");
  await expect(page.locator("#library option")).toHaveCount(1);
  await archive.freshLibrary();
  await restore(buffer);
  await expect(history).toContainText("Check the originals");
  await history.locator("summary").first().click();
  for (const version of [0, 3])
    expect(await download(`Download version ${version}`)).toEqual(Buffer.from(source));
  expect(await download("Download version 2")).toEqual(
    Buffer.from(first.replace("York, England", "Évreux")),
  );
  await page.locator(".diagnostics summary").click();
  expect(await download("Download original GEDCOM")).toEqual(Buffer.from(source));
});

test("a stale tab cannot overwrite a correction", async ({ page, archive }) => {
  await archive.restart(true);
  const other = await page.context().newPage();
  await other.goto(page.url());
  for (const tab of [page, other]) {
    await tab.getByText("Edit birth or death details").click();
    await tab.getByLabel("New value").fill(tab === page ? "1842" : "1843");
    await tab.getByLabel("Reason for correction").fill("Certificate");
    await tab.getByText("Save revision").click();
    if (tab === page)
      await expect(page.getByText("Revision history", { exact: false })).toContainText("Version 1");
  }
  await expect(other.getByRole("alert")).toContainText("Reload before saving");
  await other.close();
  await archive.restart();
  await expect(page.getByRole("button", { name: /Clara Vale.*1842/ })).toBeVisible();
});
