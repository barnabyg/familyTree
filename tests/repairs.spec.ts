import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { header } from "../src/demo.ts";
import { test, expect, upload } from "./fixture.ts";
import { repairs } from "../src/repairs.ts";
import { parse } from "../src/gedcom.ts";

const event = "1 BIRT\n2 DATE 1900-03-14\n2 PLAC York,  England\n2 SOUR @S1@\n3 PAGE 4\n";
const source = [
  header,
  "0 @I1@ INDI",
  "1 NAME Eve /Rose/",
  "1 NAME Eve /Rose/",
  event + event + event.replace("PAGE 4", "PAGE 5").trimEnd(),
  "1 DEAT",
  "2 DATE 03/04/1980",
  "0 @S1@ SOUR",
  "1 TITL Register",
  "0 TRLR",
]
  .join("\n")
  .replaceAll("\n", "\r\n");

test("preview, apply and reverse a batch while keeping different evidence and ambiguous dates", async ({
  page,
  archive,
}) => {
  await upload(page, source);
  const panel = page.locator(".find-fix");
  const history = page.locator("article > .revisions");
  await expect(panel).toContainText("6 suggested fixes");
  await panel.locator("summary").click();
  await expect(panel).toContainText("Unrecognised or ambiguous date");
  await panel.getByText("Choose individual fixes instead").click();
  await page.getByText("Clear selection").click();
  const apply = page.getByRole("button", { name: /Apply selected fixes/ });
  await expect(apply).toBeDisabled();
  await page.getByLabel("Show suggestions").selectOption("Dates");
  await page.getByText("Select shown").click();
  await expect(apply).toContainText("(2)");
  await page.getByLabel("Show suggestions").selectOption("");
  await page.getByText("Select all fixes").click();
  await panel.getByRole("checkbox").first().uncheck();
  await expect(apply).toContainText("(5)");
  await apply.click();
  await expect(panel).toContainText("1 suggested fix");
  await archive.restart();
  await history.locator("summary").first().click();
  await expect(history).toContainText("Automatic fixes");
  async function download(name: string) {
    const wait = page.waitForEvent("download");
    await page.getByText(name, { exact: true }).click();
    return readFile(await (await wait).path());
  }
  const expected = source
    .replace(event.replaceAll("\n", "\r\n"), "")
    .replaceAll("1900-03-14", "14 MAR 1900")
    .replaceAll("York,  England", "York, England");
  expect(await download("Download version 1")).toEqual(Buffer.from(expected));
  expect(await download("Download version 0")).toEqual(Buffer.from(source));
  await panel.locator("summary").click();
  await panel.getByText("Choose individual fixes instead").click();
  await apply.click();
  await expect(panel).toContainText("0 suggested fixes");
  const buffer = await download("Download backup");
  const saved = JSON.parse(buffer.toString());
  expect(saved.version).toBe(3);
  saved.project.history[0].changes[0].after = "1 JAN 1950";
  saved.sha256 = createHash("sha256").update(JSON.stringify(saved.project)).digest("hex");
  async function restore(file: Buffer) {
    await page
      .getByLabel("Restore backup")
      .setInputFiles({ name: "copy.hearth", mimeType: "application/octet-stream", buffer: file });
  }
  await archive.freshLibrary();
  await restore(Buffer.from(JSON.stringify(saved)));
  await expect(page.getByRole("alert")).toContainText("Invalid repair");
  await restore(buffer);
  await expect(panel).toContainText("0 suggested fixes");
  await history.locator("summary").first().click();
  expect(await download("Download version 2")).toEqual(
    Buffer.from(expected.replace("1 NAME Eve /Rose/\r\n", "")),
  );
  await page.getByLabel("Compare from").selectOption("0");
  await page.getByText("Restore version 0").click();
  await page.getByLabel("Reason for restoring").fill("Original evidence");
  await page.getByText("Confirm restore").click();
  await expect(panel).toContainText("6 suggested fixes");
  await history.locator("summary").first().click();
  expect(await download("Download version 3")).toEqual(Buffer.from(source));
});

test("only unambiguous supported dates are standardised", () => {
  const dates = [
    "03/04/1900",
    "29 Feb 1900",
    "1900-13-01",
    "1900-02-31",
    "Q1 1900",
    "ABT 1900",
    "BET 1900 AND 1904",
    "14/03/1900",
    "Abt. 1902",
    "29 February 2000",
  ];
  const tree = [header, "0 @I1@ INDI", ...dates.map((d) => `1 BIRT\n2 DATE ${d}`), "0 TRLR"].join(
    "\n",
  );
  expect(repairs(parse(Buffer.from(tree))).map((r) => r.change.after)).toEqual([
    "14 MAR 1900",
    "ABT 1902",
    "29 FEB 2000",
  ]);
});
