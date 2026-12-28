import { test, expect, upload } from "./fixture.ts";
import { header } from "../src/demo.ts";

test("prepare and copy a parish search offline, then explicitly open a plain archive", async ({
  page,
  archive,
  context,
}) => {
  await archive.restart();
  const external: string[] = [];
  await context.route("https://**/*", (route) => {
    external.push(route.request().url());
    return route.fulfill({ contentType: "text/html", body: "Archive" });
  });
  await upload(
    page,
    header +
      `
0 @A@ INDI
1 NAME Lucy /Webb/
1 BIRT
2 DATE ABT 1820
2 PLAC Leeds, England
0 @B@ INDI
1 NAME Isaac /Webb/
0 @F@ FAM
1 CHIL @A@
1 HUSB @B@
0 TRLR`,
  );
  await page.getByRole("button", { name: "Research queue" }).click();
  await page.getByRole("button", { name: /Was Isaac Webb/ }).click();
  const plan = page.getByRole("region", { name: "Search plan" });
  const field = (name: string) => plan.getByRole("textbox", { name, exact: true });
  await expect(field("Names")).toHaveValue("Lucy Webb");
  await expect(field("Date windows")).toHaveValue("1818–1822");
  await expect(field("Places")).toHaveValue("Leeds, England");
  await expect(field("Relatives")).toHaveValue(/Isaac Webb/);
  await expect(field("Record types")).toHaveValue(/Parish baptisms/);
  await expect(plan.getByRole("link", { name: /FreeCEN/ })).toBeVisible();
  await expect(plan.getByRole("link", { name: /FreeBMD/ })).toHaveCount(0);
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: new URL(page.url()).origin,
  });
  await field("Names").fill("Lucie Webb");
  await plan.getByLabel("Include Names").check();
  await plan.getByLabel("Include Places").check();
  await plan.getByRole("button", { name: "Copy selected terms" }).click();
  await expect(plan.getByRole("status")).toContainText("copied");
  expect((await page.evaluate(() => navigator.clipboard.readText())).replaceAll("\r\n", "\n")).toBe(
    "Lucie Webb\nLeeds, England",
  );
  expect(external).toEqual([]);
  const popup = page.waitForEvent("popup");
  const request = context.waitForEvent("request", (req) => req.url().startsWith("https:"));
  await plan.getByRole("link", { name: /FreeREG/ }).click();
  const landing = await request;
  await expect((await popup).getByText("Archive", { exact: true })).toBeVisible();
  expect(landing.url()).toBe("https://www.freereg.org.uk/");
  expect(landing.method()).toBe("GET");
  expect(await landing.headerValue("referer")).toBeNull();
  expect(external).toEqual(["https://www.freereg.org.uk/"]);
});

test("suggest civil registration in Wales and offer generic guidance elsewhere", async ({
  page,
  archive,
}) => {
  await archive.restart();
  await upload(
    page,
    header +
      `
0 @A@ INDI
1 NAME Ruth /Evans/
1 BIRT
2 DATE 1837
2 PLAC Newport, Wales
0 @B@ INDI
1 NAME Grace /Jones/
1 BIRT
2 DATE 1888
2 PLAC Sydney, New South Wales
0 TRLR`,
  );
  const open = page.getByRole("button", { name: "Research queue" });
  await open.click();
  await page.getByRole("button", { name: /When and where was Ruth/ }).click();
  const plan = page.getByRole("region", { name: "Search plan" });
  await expect(plan.getByRole("link", { name: /FreeBMD/ })).toHaveAttribute(
    "href",
    "https://www.freebmd.org.uk/",
  );
  await expect(plan.getByRole("link", { name: /FreeREG/ })).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: /Grace Jones/ }).click();
  await open.click();
  await page.getByRole("button", { name: /When and where was Grace/ }).click();
  await expect(plan).toContainText("local archive");
  await expect(plan.getByRole("link")).toHaveCount(0);
  await plan.getByLabel("Research area").selectOption({ label: "England and Wales" });
  await expect(plan.getByRole("link", { name: /FreeREG/ })).toHaveCount(0);
  await expect(plan.getByRole("link", { name: /FreeCEN/ })).toHaveAttribute(
    "href",
    "https://www.freecen.org.uk/",
  );
});
