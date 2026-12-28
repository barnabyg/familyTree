import { expect, test, upload } from "./fixture.ts";
import { header } from "../src/demo.ts";

test("audit all people, retain citations and explain only disjoint intervals", async ({
  page,
  archive,
}) => {
  await archive.restart();
  await upload(
    page,
    `${header}
0 @A@ INDI
1 NAME Compatible
1 BIRT
2 DATE ABT 1840
1 BIRT
2 DATE 1839
1 BIRT
2 DATE BET 1838 AND MAR 1839
1 BIRT
2 DATE FROM FEB 1839 TO 1845
1 BIRT
2 DATE MAR 1839
1 BIRT
2 DATE 31 MAR 1839
1 BIRT
2 DATE BEF APR 1839
1 BIRT
2 DATE AFT 1838
0 @B@ INDI
1 NAME Conflict
1 BIRT
2 DATE 1787
2 SOUR @S1@
3 PAGE folio 42
1 BIRT
2 DATE 1789
2 SOUR @S2@
1 DEAT
2 DATE BEF 1787
1 DEAT
2 DATE AFT 1789
0 @C@ INDI
1 NAME Unclear
1 BIRT
2 DATE 29 FEB 1900
1 BIRT
2 DATE before the flood
1 BIRT
2 DATE 1901
0 @D@ INDI
1 NAME Boundaries
1 BIRT
2 DATE ABT 1840
1 BIRT
2 DATE 1842
1 BIRT
2 DATE 1843
1 DEAT
2 DATE AFT 1 JAN 1900
1 DEAT
2 DATE 1 JAN 1900
0 @S1@ SOUR
1 TITL Parish
0 @S2@ SOUR
1 TITL Census
0 TRLR`,
  );
  const findings = page.getByRole("region", { name: "Date findings" });
  await page.getByText("Chronology audit · 3 of 4 people").click();
  await expect(findings).toHaveCount(0);
  await page.getByRole("searchbox").fill("Compatible");
  await page.getByRole("button", { name: /Conflict.*Findings/ }).click();
  await expect(page.getByRole("heading", { name: "Conflict", exact: true })).toBeVisible();
  for (const value of [
    "1787 · @S1@ · folio 42",
    "1789 · @S2@",
    "Incompatible birth dates",
    "Incompatible death dates",
    "Birth after death",
    "BEF 1787",
    "AFT 1789",
    "±2 years",
  ])
    await expect(findings).toContainText(value);
  await page.getByRole("button", { name: /Unclear.*Findings/ }).click();
  await expect(findings).toContainText("Unknown dates");
  await expect(findings).toContainText("29 FEB 1900");
  await expect(findings).toContainText("before the flood");
  await expect(findings).not.toContainText("Incompatible");
  await page.getByRole("button", { name: /Boundaries.*Findings/ }).click();
  await expect(findings.getByText("Incompatible birth dates")).toHaveCount(2);
  await expect(findings).toContainText("Incompatible death dates");
});

test("separate impossible order from age prompts on explicit biological links", async ({
  page,
  archive,
}) => {
  await archive.restart();
  await upload(
    page,
    `${header}
0 @C@ INDI
1 NAME Child
1 BIRT
2 DATE 1900
0 @P@ INDI
1 NAME Later
1 BIRT
2 DATE 1901
2 SOUR Register
0 @M@ INDI
1 NAME Young
1 BIRT
2 DATE 1890
0 @O@ INDI
1 NAME Older
1 BIRT
2 DATE 1800
0 @F@ FAM
1 CHIL @C@
2 _FREL adopted
2 _MREL birth
1 WIFE @M@
1 HUSB @O@
0 @G@ FAM
1 CHIL @C@
1 WIFE @P@
1 HUSB @M@
0 TRLR`,
  );
  const findings = page.getByRole("region", { name: "Date findings" });
  await expect(findings).toContainText("Parent born after child");
  await expect(findings).toContainText("1901 · Register");
  await expect(findings).toContainText("1900");
  await expect(findings.getByText(/Review prompt/)).toHaveCount(1);
  await expect(findings).toContainText("under 12");
  await expect(findings).not.toContainText("Older");
});

test("compare long month names and clear numeric dates without guessing ambiguous dates", async ({
  page,
  archive,
}) => {
  await archive.restart();
  await upload(
    page,
    `${header}
0 @X@ INDI
1 NAME Example
1 BIRT
2 DATE Abt. 1840
1 BIRT
2 DATE 23 September 1839
1 BIRT
2 DATE 23/09/1839
1 BIRT
2 DATE September 23 1839
1 BIRT
2 DATE 1839-09-23
1 BIRT
2 DATE c1840
1 BIRT
2 DATE 03/04/1900
1 DEAT
2 DATE Aft. 1900
1 DEAT
2 DATE October 1900
0 TRLR`,
  );
  const report = page.getByRole("region", { name: "Date findings" });
  await expect(report).toContainText("03/04/1900");
  await expect(report).not.toContainText("1839");
  await expect(report).not.toContainText("1840");
  await expect(report).toContainText("Incompatible death dates");
  await expect(report).toContainText("October 1900");
  await expect(report).toContainText("Aft. 1900");
});
