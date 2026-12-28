import { test, expect, upload } from "./fixture.ts";
import { archiveSearch, gazetteMatches, wikiMatches } from "../src/archives.ts";
import { header } from "../src/demo.ts";
import { localResearch } from "../src/leads.ts";
import { audit } from "../src/chronology.ts";
import { dateChoices } from "../src/dateChoices.ts";
import { directory } from "../src/directory.ts";
import { parse } from "../src/gedcom.ts";

async function collect<T>(iterator: AsyncIterable<T>) {
  const results: T[] = [];
  for await (const result of iterator) results.push(result);
  return results;
}
const sample = [
  header,
  "0 @I1@ INDI",
  "1 NAME Alice /Vale/",
  "1 BIRT",
  "2 DATE 1840",
  "2 PLAC York, England",
  "1 DEAT",
  "2 DATE 1900",
  "1 DEAT",
  "2 DATE 1902",
  "1 BURI",
  "2 DATE 4 JAN 1901",
  "2 SOUR @S1@",
  "3 PAGE 42",
  "1 NOTE private text",
  "0 @I2@ INDI",
  "1 NAME Sam /Vale/",
  "1 BIRT",
  "2 DATE 1981",
  "1 BIRT",
  "2 DATE 1982",
  "0 @S1@ SOUR",
  "1 TITL Burial register",
  "0 TRLR",
].join("\n");

const records = parse(Buffer.from(sample));
const research = localResearch(
  records,
  audit(directory(records), new Map()),
  dateChoices(records, []),
);
const match = {
  Name: "Vale-42",
  IsLiving: 0,
  FirstName: "Alice",
  LastNameAtBirth: "Vale",
  BirthDate: "1840-01-12",
  DeathDate: "1900-12-13",
};

test("search only deceased subjects, reject namesakes and trace references without trusting external URLs", async () => {
  const q = research[0].lookup;
  if (!q) throw new Error("Missing query");
  expect(research[1].lookup).toBeUndefined();
  expect(research[0].local[0].detail).toContain("Check 1902");
  const data = [
    {
      status: 0,
      matches: [
        match,
        { ...match, IsLiving: 1 },
        { ...match, BirthDate: "1760-01-12" },
        { ...match, DeathDate: "1940-01-01" },
        { ...match, Name: "https://example.org" },
      ],
    },
  ];
  expect(wikiMatches(data, q)).toHaveLength(1);
  const page = {
    id: "https://www.thegazette.co.uk/London/issue/123/page/2",
    published: "1901-01-01",
    content: "<em>Alice</em> Vale, deceased",
  };
  const notices = { "f:total": "2", entry: [page, { ...page, id: "https://example.org" }] };
  expect(gazetteMatches(notices, q)).toHaveLength(1);
  const requests: URL[] = [];
  const found = await collect(
    archiveSearch(
      [q],
      new AbortController().signal,
      async (url) => {
        requests.push(url);
        if (url.hostname === "www.thegazette.co.uk") return notices;
        if (url.searchParams.get("action") === "getBio")
          return [
            {
              Name: match.Name,
              bio: "<ref>Death index https://familysearch.org/ark:/61903/1:1:TEST-1</ref><ref>Probate https://probatesearch.service.gov.uk/</ref>",
            },
          ];
        return data;
      },
      0,
    ),
  );
  expect(found[0].leads).toHaveLength(4);
  expect(JSON.stringify(requests)).not.toMatch(/private|Sam|York|@I1@|Burial/);
  const errors = await collect(
    archiveSearch(
      [q],
      new AbortController().signal,
      async () => {
        throw new Error("429");
      },
      0,
    ),
  );
  expect(errors[0].errors).toHaveLength(2);
});

test("search on demand, inspect a timing problem and keep the lead across restart", async ({
  page,
  archive,
}) => {
  let calls = 0;
  await page.route("**/search-archives?*", async (route) => {
    calls++;
    await route.fulfill({
      contentType: "application/x-ndjson",
      body: `${JSON.stringify({ question: research[0].question, leads: [{ title: "WikiTree · Vale-42", url: "https://www.wikitree.com/wiki/Vale-42", detail: "Possible identity" }], errors: [] })}\n`,
    });
  });
  await upload(page, sample);
  await page.locator(".find-fix > summary").click();
  const panel = page.getByRole("region", { name: "Additional evidence" });
  await expect(panel).toContainText("Search 1 conflict");
  await panel.getByText(/Alice Vale.*Check chronology/).click();
  await expect(panel.getByText(/Check 1902/)).toBeVisible();
  expect(calls).toBe(0);
  await panel.getByRole("button", { name: "Search free archives" }).click();
  await expect(panel.getByRole("status")).toContainText("1 with online leads");
  await expect(panel.getByRole("link")).toHaveAttribute(
    "href",
    "https://www.wikitree.com/wiki/Vale-42",
  );
  await panel.getByText("Save lead to journal").first().click();
  await expect(panel.getByText("Saved to journal")).toBeVisible();
  await archive.restart();
  await page.getByRole("button", { name: "Research queue" }).click();
  await page.getByRole("button", { name: /When did Alice Vale die/ }).click();
  await expect(page.getByRole("region", { name: "Research journal" })).toContainText(
    "Possible identity",
  );
  expect(calls).toBe(1);
});
