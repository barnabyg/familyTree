import { chromium, type Browser, type Page } from "playwright";
import { setTimeout as pause } from "node:timers/promises";
import { years, type Lead, type Lookup } from "./leads.ts";

const site = "https://probatesearch.service.gov.uk/";
export function calendarYears(q: Lookup) {
  if (!q.uk || q.kind !== "death") return [];
  const current = new Date().getUTCFullYear();
  return [...new Set(years(q.deaths).flatMap((year) => [year, year + 1]))]
    .filter((y) => y >= 1858 && y <= current)
    .sort((a, b) => a - b);
}

// The public calendar groups historic pages by grant year. Use only the public
// search form, never fill in the order form or add a document to a basket.
async function searchYear(page: Page, q: Lookup, year: number): Promise<Lead[]> {
  page.setDefaultTimeout(45000);
  await page.goto(site, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.getByRole("textbox", { name: /last name/i }).fill(q.last);
  await page.getByRole("textbox", { name: /first name/i }).fill(q.first);
  await page.getByLabel("Year of death", { exact: true }).fill(String(year));
  await page.getByRole("radio", { name: "No", exact: true }).check();
  const next = page.getByRole("button", { name: /Save and continue/i });
  await next.click();
  await page.getByRole("heading", { name: "Advanced search" }).waitFor();
  await next.click();
  await page.getByRole("heading", { name: "Results for" }).waitFor();
  const count = page.getByText(/^\d+ document pages? returned$/i).first();
  await count.waitFor();
  const pages = Number.parseInt(await count.innerText(), 10);
  const leads: Lead[] = [];
  const rows = await page.locator("table tbody tr").allInnerTexts();
  for (const row of rows.slice(0, 10)) {
    const [last, first, death, grant, number] = row.split("\t");
    if (
      !death ||
      !grant ||
      last.toLowerCase() !== q.last.toLowerCase() ||
      first.split(" ")[0].toLowerCase() !== q.first.toLowerCase()
    )
      continue;
    leads.push({
      title: `Government probate · ${first} ${last}`,
      detail: `Death ${death} · Grant ${grant} · ${number}. Confirm identity in the register.`,
      url: site,
    });
  }
  if (!pages) return leads;
  const lead: Lead = {
    title: `Government probate · ${year} calendar`,
    detail: `${q.first} ${q.last} · ${pages} candidate ${pages === 1 ? "page" : "pages"}. Check the name, address, relatives and death date. The year searched can be the grant year. Only the first page is previewed.`,
    url: site,
  };
  leads.push(lead);
  await page
    .getByText(/Click to Open Image/i)
    .first()
    .click();
  const image = page.locator("canvas").last();
  await page.getByRole("button", { name: "Zoom +", exact: true }).waitFor();
  await page.waitForFunction(() => {
    const canvas = document.querySelectorAll("canvas");
    const last = canvas[canvas.length - 1];
    return last && last.width > 500 && last.height > 500 && last.toDataURL().length > 25000;
  });
  const png = await image.evaluate((c: HTMLCanvasElement) => c.toDataURL("image/png"));
  if (png.length < 4000000) lead.scan = png;
  return leads;
}

export async function probate(q: Lookup, signal: AbortSignal) {
  const leads: Lead[] = [];
  let browser: Browser | undefined;
  const cancel = () => {
    void browser?.close();
  };
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(360000)]);
  bounded.addEventListener("abort", cancel, { once: true });
  try {
    browser = await chromium
      .launch({ headless: true, timeout: 60000 })
      .catch(() => chromium.launch({ channel: "msedge", headless: true, timeout: 60000 }));
    for (const year of calendarYears(q)) {
      bounded.throwIfAborted();
      const page = await browser.newPage();
      try {
        leads.push(...(await searchYear(page, q, year)));
      } finally {
        await page.close();
      }
      await pause(1500, undefined, { signal: bounded });
    }
    return leads;
  } finally {
    bounded.removeEventListener("abort", cancel);
    await browser?.close();
  }
}
