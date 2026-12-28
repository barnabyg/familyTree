import { test, expect, upload } from "./fixture.ts";
import { demo } from "../src/demo.ts";

test("find namesakes, inspect relatives and keep events separate", async ({ page, archive }) => {
  await archive.restart();
  await upload(page, demo);
  const profile = page.getByRole("region", { name: "Person details" });
  const search = page.getByRole("searchbox");
  await expect(profile).toContainText("Clara Brooks");
  await search.fill("bROoks");
  await expect(page.getByRole("button", { name: /Clara Vale/ })).toHaveCount(1);
  await search.fill("Vale Clara");
  await expect(page.getByRole("button", { name: /Clara Vale/ })).toHaveCount(2);
  await expect(page.getByRole("button", { name: /1840/ })).toContainText("Partner · Arthur Vale");
  const child = page.getByRole("button", { name: /1865/ });
  await expect(child).toContainText("Parent · Arthur Vale");
  await child.click();
  await expect(profile).toContainText("1865");
  await expect(profile).not.toContainText("Leeds");
  await expect(profile).not.toContainText("Clara Brooks");
  await search.fill("Nonsense");
  await expect(page.getByText(/No matching people/)).toBeVisible();
  await expect(profile).toHaveCount(0);
});

test("preserve conflicting events, continued notes and literal markup in date order", async ({
  page,
  archive,
}) => {
  await archive.restart();
  await upload(
    page,
    demo
      .replace(
        "1 RESI",
        `1 NOTE @N1@
1 OCCU Potter
1 BIRT
2 DATE 5 Feb 1839
2 PLAC Bath
2 NOTE River
3 CONC side
3 CONT <img src="https://example.org/picture">
1 RESI
2 DATE 9 DEC 1839
1 RESI`,
      )
      .replace(
        "0 TRLR",
        `0 @N1@ NOTE Studio
1 CONT Journal
0 TRLR`,
      ),
  );
  const profile = page.getByRole("region", { name: "Person details" });
  await expect(profile).toContainText("Studio Journal");
  const entries = profile.getByRole("listitem");
  await expect(entries).toContainText([
    "5 Feb 1839BirthBath",
    "9 DEC 1839Residence",
    "ABT 1840BirthYork",
    "1871ResidenceLeeds",
    "Date unknownOccupationPotter",
  ]);
  await expect(entries.first()).toContainText('Riverside <img src="https://example.org/picture">');
  await expect(profile.locator("img")).toHaveCount(0);
});
