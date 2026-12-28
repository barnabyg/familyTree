import { test, expect, upload } from "./fixture.ts";
import { header } from "../src/demo.ts";

test("parent-specific evidence stays separate from household and event citations", async ({
  page,
  archive,
}) => {
  await archive.restart();
  await upload(
    page,
    `${header}
0 @C@ INDI
1 NAME Robin /Hill/
1 FAMC @F@
2 SOUR @S@
3 PAGE Sheet 8
3 NOTE Family register
1 RESI
2 DATE 1881
2 SOUR @S@
3 PAGE Sheet 8
3 DATA
4 TEXT Lodger
3 NOTE @N@
2 SOUR @S@
3 PAGE Sheet 8
3 NOTE Rechecked
2 SOUR @S@
3 PAGE Sheet 9
0 @M@ INDI
1 NAME Maria /Hill/
0 @P@ INDI
1 NAME Perry /Hill/
0 @F@ FAM
1 WIFE @M@
1 HUSB @P@
1 CHIL @C@
2 _MREL Birth
3 SOUR @T@
4 PAGE Hill pedigree
3 SOUR @T2@
0 @T@ SOUR
1 TITL Ancestry Family Trees
0 @T2@ SOUR
1 TITL Geneanet Community Trees Index
0 @S@ SOUR
1 TITL Census
1 AUTH Registrar
1 PUBL Public office
1 NOTE Source note
1 REPO @R@
2 CALN CX7
0 @R@ REPO
1 NAME County archive
1 NOTE By appointment
0 @N@ NOTE Marginal
1 CONC ia
1 CONT Handwriting unclear
0 TRLR`,
  );
  const evidence = page.getByRole("region", { name: "Evidence" });
  const claims = evidence.getByLabel("Choose a claim");
  await expect(claims.getByRole("option")).toHaveText([/Maria/, /Perry/, /Residence/]);
  await expect(evidence).toContainText("Only family trees cited directly.");
  await expect(evidence.getByText(/not independent corroboration/)).toHaveCount(2);
  await evidence.getByText(/Ancestry Family Trees/).click();
  await expect(evidence.getByText(/CHIL \/ _MREL Birth/).filter({ visible: true })).toBeVisible();
  await claims.selectOption({ index: 1 });
  await expect(evidence).toContainText("No direct citation");
  await expect(evidence).not.toContainText("Hill pedigree");
  await evidence.getByText(/Sheet 8 · 3 references/).click();
  await expect(evidence.getByText("Context only")).toHaveCount(4);
  await expect(evidence.getByText(/FAMC membership/)).toBeVisible();
  await claims.selectOption({ index: 2 });
  await expect(evidence).toContainText("Direct citation recorded");
  await expect(evidence).not.toContainText("Family register");
  await expect(evidence.getByText(/Sheet 9 · 1 reference/)).toBeVisible();
  await evidence.getByText(/Sheet 8 · 2 references/).click();
  for (const detail of [
    "Registrar",
    "Public office",
    "Source note",
    "County archive",
    "CX7",
    "By appointment",
    "Lodger",
    "Marginalia Handwriting unclear",
    "Rechecked",
  ]) {
    await expect(evidence.getByText(detail).filter({ visible: true })).toBeVisible();
  }
});

test("incomplete citations and inline sources stay readable", async ({ page, archive }) => {
  await archive.restart();
  await upload(
    page,
    `${header}
0 @C@ INDI
1 NAME Robin /Hill/
1 BIRT
2 SOUR @missing@
3 NOTE @none@
2 SOUR Register transcription
3 TEXT Page torn
2 SOUR @S@
0 @S@ SOUR
1 REPO @broken@
0 TRLR`,
  );
  const evidence = page.getByRole("region", { name: "Evidence" });
  await evidence.getByText(/Missing source @missing@ · No locator/).click();
  await expect(evidence.getByText(/Missing note @none@/)).toBeVisible();
  await evidence.getByText(/Register transcription/).click();
  await expect(evidence.getByText(/Page torn/)).toBeVisible();
  await evidence.getByText(/Untitled source/).click();
  await expect(evidence.getByText("Missing repository @broken@")).toBeVisible();
});
