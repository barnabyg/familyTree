import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test, upload } from "./fixture.ts";
import { demo } from "../src/demo.ts";

async function download(page: Page, name: string) {
  const done = page.waitForEvent("download");
  await page.getByText(name, { exact: true }).click();
  const file = await done;
  return readFile(await file.path());
}
async function restore(page: Page, buffer: Buffer) {
  await page
    .getByLabel("Restore backup")
    .setInputFiles({ name: "project.hearth", mimeType: "application/octet-stream", buffer });
}

test("resume research offline from the backup alone after losing the source library", async ({
  page,
  archive,
}) => {
  const original = Buffer.from(`\uFEFF${demo.replaceAll("\n", "\r\n")}`);
  await upload(page, original, "Valé.ged");
  const dialog = page.getByRole("dialog");
  const journal = dialog.getByRole("region", { name: "Research journal" });
  const review = dialog.getByRole("region", { name: "Your review" });
  const history = review.getByRole("article");
  async function open(state: string) {
    await page.getByRole("button", { name: /Clara Vale.*1865/ }).click();
    await page.getByRole("button", { name: "Research queue" }).click();
    await dialog.getByLabel("Review state").selectOption(state);
    await dialog.getByRole("button", { name: /Was Edith Stone a parent of Arthur/ }).click();
  }
  await open("Open");
  await journal.getByText("Log a search").click();
  await journal.getByLabel("Collection").fill("Ripon baptisms");
  await journal.getByLabel("Search scope").fill("Vale, 1836–1841");
  await journal.getByLabel("Search date").fill("2025-04-03");
  await journal.getByLabel("Outcome").selectOption("No matches");
  await journal.getByLabel("Notes").fill("Incomplete register");
  await journal.getByText("Save search").click();
  await expect(journal).toContainText("Incomplete register");
  await journal.getByText("Add evidence").click();
  await journal.getByLabel("Source reference").fill("Register · folio 17");
  await journal.getByLabel("Transcription").fill("Mother: Mary");
  await journal.getByLabel("Interpretation").fill("Different first name");
  await journal.getByLabel("Effect on the claim").selectOption("Contradicts");
  await journal.getByText("Save evidence").click();
  await expect(journal).toContainText("Contradicts");
  for (const [choice, reason] of [
    ["Rejected", "Mary appears instead."],
    ["Disputed", "Possibly a namesake."],
  ]) {
    await review.getByLabel("Claim assessment").selectOption(choice);
    await review.getByLabel("Reasons").fill(reason);
    await review.getByText("Save conclusion").click();
    await expect(history.first()).toContainText(reason);
  }
  await review.getByText("Resolve question").click();
  await expect(history.first()).toContainText("Question resolved");
  const decisions = await history.allTextContents();
  await dialog.getByText("Close", { exact: true }).click();
  const file = await download(page, "Download backup");
  await archive.freshLibrary();
  await expect(page.getByRole("heading", { name: "Start your family archive" })).toBeVisible();
  await restore(page, file);
  await expect(page.getByRole("status")).toContainText("Restored as Valé.ged");
  await page.locator(".diagnostics summary").click();
  expect(await download(page, "Download original GEDCOM")).toEqual(original);
  await archive.restart();
  await open("Resolved");
  await expect(dialog).toContainText("Vale Family Tree · Entry 17");
  await expect(journal.getByRole("article")).toHaveCount(2);
  for (const value of [
    "2025-04-03 · Ripon baptisms · No matches",
    "Vale, 1836–1841",
    "Incomplete register",
    "Contradicts · Register · folio 17",
    "Mother: Mary",
    "Different first name",
  ])
    await expect(journal).toContainText(value);
  await expect(review).toContainText("Resolved · Disputed");
  await expect(history).toHaveText(decisions);
  await review.getByText("Reopen question").click();
  await expect(history.first()).toContainText("Question reopened");
  await archive.restart();
  await open("Open");
  await expect(history).toHaveCount(4);
  await expect(review).toContainText("Open · Disputed");
});

test("read the fixed v1 example independently of the current writer", async ({ page, archive }) => {
  await archive.restart();
  await restore(page, await readFile("tests/v1.hearth"));
  await expect(page.getByRole("status")).toContainText("Restored as Rowan.ged");
  await page.getByRole("button", { name: "Research queue" }).click();
  await page.getByLabel("Review state").selectOption("Deferred");
  await page.getByRole("button", { name: /When and where was Dana Rowan/ }).click();
  await expect(page.getByRole("region", { name: "Your review" })).toContainText(
    "Deferred · Tentative",
  );
  await expect(page.getByRole("region", { name: "Research journal" })).toContainText(
    "Local index · No matches",
  );
});

test("reject corrupt or unsupported backups without disturbing an existing project", async ({
  page,
  archive,
}) => {
  await archive.restart(true);
  await page.getByRole("button", { name: /Clara Vale.*1865/ }).click();
  await page.getByRole("button", { name: "Research queue" }).click();
  await page.getByRole("button", { name: /When and where was Arthur/ }).click();
  await page.getByText("Defer question").click();
  await expect(page.getByRole("region", { name: "Your review" })).toContainText(
    "Deferred · Unassessed",
  );
  await page.getByRole("dialog").getByText("Close", { exact: true }).click();
  const file = await download(page, "Download backup");
  const saved = JSON.parse(file.toString());
  expect(saved.version).toBe(1);
  function edited(fields: object) {
    const project = { ...saved.project, ...fields };
    const sha256 = createHash("sha256").update(JSON.stringify(project)).digest("hex");
    return Buffer.from(JSON.stringify({ ...saved, project, sha256 }));
  }
  const question = JSON.stringify(["birth", "@I2@"]);
  const cases: [Buffer, string][] = [
    [file.subarray(0, 100), "Invalid backup file"],
    [Buffer.from(JSON.stringify({ ...saved, version: 2 })), "Unsupported backup version"],
    [Buffer.from(JSON.stringify({ ...saved, sha256: "bad" })), "checksum mismatch"],
    [edited({ original: Buffer.from("0 HEAD").toString("base64") }), "GEDCOM"],
    [edited({ journal: [{ question, entry: { kind: "invalid" } }] }), "Invalid journal entry"],
    [
      edited({
        reviews: [{ question, recorded: new Date().toISOString(), decision: { state: "Gone" } }],
      }),
      "Invalid review decision",
    ],
    [
      edited({
        reviews: [
          { question: "absent", recorded: new Date().toISOString(), decision: { state: "Open" } },
        ],
      }),
      "Unknown research question",
    ],
  ];
  for (const [bad, error] of cases) {
    await restore(page, bad);
    await expect(page.getByRole("alert")).toContainText(error);
  }
  await archive.restart();
  await expect(page.locator("#library option")).toHaveCount(1);
  expect(await download(page, "Download backup")).toEqual(file);
  await restore(page, file);
  await expect(page.getByRole("status")).toContainText("Restored as");
  const library = page.getByLabel("Project library");
  await expect(library.getByRole("option")).toHaveCount(2);
  await expect(library).toHaveValue("2");
  await page.getByRole("button", { name: /Clara Vale.*1865/ }).click();
  await page.getByRole("button", { name: "Research queue" }).click();
  await page.getByLabel("Review state").selectOption("Deferred");
  await page.getByRole("button", { name: /When and where was Arthur/ }).click();
  await page.getByText("Reopen question").click();
  await expect(page.getByRole("region", { name: "Your review" })).toContainText(
    "Open · Unassessed",
  );
  await page.getByRole("dialog").getByText("Close", { exact: true }).click();
  await library.selectOption("1");
  await expect(library).toHaveValue("1");
  await expect(library).toBeEnabled();
  expect(await download(page, "Download backup")).toEqual(file);
});
