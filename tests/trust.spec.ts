import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { header } from "../src/demo.ts";
import { expect, test, upload } from "./fixture.ts";
import { calendarYears } from "../src/probate.ts";
import { archiveSearch } from "../src/archives.ts";
import { matchTranscripts } from "../src/transcripts.ts";
import { policy } from "../src/trust.ts";

const sample = [
  header,
  "0 @I1@ INDI",
  "1 NAME Helen /Vale/",
  "1 BIRT",
  "2 DATE 1880",
  "2 SOUR @B@",
  "1 BIRT",
  "2 DATE 1882",
  "1 DEAT",
  "2 DATE 1930",
  "2 SOUR @D@",
  "1 DEAT",
  "2 DATE 1932",
  "0 @B@ SOUR",
  "1 TITL FreeREG Birth Register",
  "0 @D@ SOUR",
  "1 TITL Death Certificate",
  "0 TRLR",
].join("\n");

test("trust changes affect future choices and a scan stays with the right decision through undo and recovery", async ({
  page,
  archive,
}) => {
  await upload(page, sample);
  const register = page.locator(".trust");
  const history = page.locator("article > .revisions");
  const panel = page.locator(".find-fix");
  await panel.locator("summary").first().click();
  await expect(panel.getByText("Resolve supported dates (1)")).toBeVisible();
  await register.locator("summary").first().click();
  await register.getByLabel(/Automatic use for FreeREG ·/).check();
  await register.getByText("Save source settings").click();
  await expect(register).toContainText("Source settings saved");
  await panel.getByText("Resolve supported dates (2)").click();
  await expect(panel).toContainText("2 preferred dates saved");
  await register.getByLabel(/Trust for FreeREG ·/).selectOption("Excluded");
  await register.getByText("Save source settings").click();
  await expect(register).toContainText("Source settings saved");
  await history.locator("summary").first().click();
  const docs = history.locator(".record-files");
  await docs.locator("summary").click();
  await docs.getByLabel("Resolved change").selectOption({ index: 1 });
  await docs.getByLabel("Record citation or reference").fill("County certificate 123");
  const buffer = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ/gAAAAASUVORK5CYII=",
    "base64",
  );
  await docs
    .getByLabel(/Document · JPEG/)
    .setInputFiles({ name: "scan.png", mimeType: "image/png", buffer });
  await docs.getByText("Attach document").click();
  await expect(docs).toContainText("Document attached");
  await expect(docs.locator("small")).toContainText("Death");
  await expect(docs.getByRole("img")).toBeVisible();
  await history.getByText("Restore version 0").click();
  await history.getByLabel("Reason for restoring").fill("Recheck sources");
  await history.getByText("Confirm restore").click();
  await expect(history.locator("summary").first()).toContainText("Version 2");
  await archive.restart();
  async function download(name: string) {
    const wait = page.waitForEvent("download");
    await page.getByText(name, { exact: true }).click();
    return readFile(await (await wait).path());
  }
  const backup = await download("Download backup");
  const saved = JSON.parse(backup.toString());
  expect(saved.version).toBe(6);
  expect(saved.project.documents[0].line).toBe(saved.project.history[0].changes[1].line);
  saved.project.documents[0].line = 999;
  saved.sha256 = createHash("sha256").update(JSON.stringify(saved.project)).digest("hex");
  async function restore(bytes: Buffer) {
    await page
      .getByLabel("Restore backup")
      .setInputFiles({ name: "saved.hearth", mimeType: "application/octet-stream", buffer: bytes });
  }
  await archive.freshLibrary();
  await restore(Buffer.from(JSON.stringify(saved)));
  await expect(page.getByRole("alert")).toContainText("Invalid supporting document");
  await restore(backup);
  await register.locator("summary").first().click();
  await expect(register.getByLabel(/Trust for FreeREG ·/)).toHaveValue("Excluded");
  await panel.locator("summary").first().click();
  await expect(panel.getByText("Resolve supported dates (1)")).toBeVisible();
  await history.locator("summary").first().click();
  await docs.locator("summary").click();
  await expect(docs).toContainText("County certificate 123");
  expect(await download("Download scan.png")).toEqual(buffer);
  expect(await download("Download version 2")).toEqual(Buffer.from(sample));
});

test("apply source exclusions and search local rows and grant years", async () => {
  const q = {
    question: "q",
    first: "Helen",
    last: "Vale",
    name: "Helen Vale",
    births: ["1880"],
    deaths: ["1930", "1932"],
    kind: "death",
    uk: true,
    englandWales: true,
  };
  expect(calendarYears(q)).toEqual([1930, 1931, 1932, 1933]);
  const off = { rating: "Excluded", automatic: false } as const;
  const trust = { wiki: off, gazette: off, probate: off };
  let calls = 0;
  for await (const result of archiveSearch(
    [q],
    new AbortController().signal,
    async () => {
      calls++;
      return [];
    },
    0,
    trust,
    true,
  )) {
    expect(result.errors).toEqual([]);
  }
  expect(calls).toBe(0);
  expect(policy({ bmd: off }, "FreeBMD Birth Index").rating).toBe("Excluded");
  const cases = [{ ...q, dates: q.deaths, label: "Helen", local: [] }];
  for (const site of ["FreeBMD", "FreeREG", "FreeCEN"]) {
    const matches = matchTranscripts(
      cases,
      "Deaths\t1930\tVale\tHelen\nJohn Vale 1930\nHelen Vale 1800",
      site,
      "rows.tsv",
    );
    expect(matches.get("q")).toHaveLength(1);
  }
});
