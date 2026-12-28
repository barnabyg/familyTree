import { readFile } from "node:fs/promises";
import { test, expect, upload } from "./fixture.ts";
import { demo } from "../src/demo.ts";

test("repeat an audit after restarting without losing searches or competing evidence", async ({
  page,
  archive,
}) => {
  await archive.restart(true);
  const queue = page.getByRole("dialog", { name: "Research queue" });
  const journal = queue.getByRole("region", { name: "Research journal" });
  async function open(person: RegExp) {
    await page.getByRole("button", { name: person }).first().click();
    await page.getByRole("button", { name: "Research queue" }).click();
    await queue.getByRole("button", { name: /Was Edith Stone a parent of Arthur Vale/ }).click();
    await expect(queue).toContainText("Vale Family Tree");
  }
  await open(/Clara Vale.*1865/);
  await journal.getByText("Log a search").click();
  await journal.getByLabel("Collection").fill("Parish baptisms");
  await journal.getByLabel("Search scope").fill("Ripon, Vale, 1836–1841");
  await journal.getByLabel("Search date").fill("2025-03-01");
  await journal.getByLabel("Outcome").selectOption("No matches");
  await journal.getByLabel("Notes").fill("Missing page for May");
  await journal.getByRole("button", { name: "Save search" }).click();
  await expect(journal).toContainText("2025-03-01 · Parish baptisms · No matches");
  for (const [stance, mother, reason] of [
    ["Supports", "Edith", "Same address"],
    ["Contradicts", "Mary", "Different mother"],
  ]) {
    await journal.getByText("Add evidence").click();
    await journal.getByLabel("Source reference").fill(`Local register · ${mother}`);
    await journal.getByLabel("Transcription").fill(`Mother: ${mother}`);
    await journal.getByLabel("Interpretation").fill(reason);
    await journal.getByLabel("Effect on the claim").selectOption(stance);
    await journal.getByRole("button", { name: "Save evidence" }).click();
    await expect(journal).toContainText(`${stance} · Local register · ${mother}`);
  }
  await queue.getByText("Back to questions").click();
  await queue.getByRole("button", { name: /Was Walter Vale a parent of Arthur Vale/ }).click();
  await expect(journal).toContainText("No searches or evidence");
  await archive.restart();
  await open(/Arthur Vale.*1837/);
  await expect(journal.getByRole("article")).toHaveCount(3);
  for (const fact of [
    "2025-03-01 · Parish baptisms · No matches",
    "Ripon, Vale, 1836–1841",
    "Missing page for May",
    "Contradicts · Local register · Mary",
    "Mother: Mary",
    "Different mother",
    "Supports · Local register · Edith",
    "Mother: Edith",
    "Same address",
  ])
    await expect(journal).toContainText(fact);
  await queue.getByRole("button", { name: "Close" }).click();
  await page.locator(".diagnostics summary").click();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download original GEDCOM" }).click();
  expect(await readFile(await (await download).path())).toEqual(Buffer.from(demo));
  await upload(page, demo.replace("Weaver", "Tailor"), "Another.ged");
  await expect(page.getByRole("heading", { name: "Another.ged" })).toBeVisible();
  await open(/Arthur Vale.*1837/);
  await expect(journal).toContainText("No searches or evidence");
});
