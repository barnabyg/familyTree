import { test as base, expect, type Page } from "@playwright/test";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
export { expect };
export async function upload(page: Page, content: string | Buffer, name = "Tree.ged") {
  await page
    .getByLabel("Import GEDCOM")
    .setInputFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from(content) });
}
export const test = base.extend<{
  archive: { freshLibrary: () => Promise<void>; restart: (demo?: boolean) => Promise<void> };
}>({
  archive: async ({ page }, use) => {
    let home = mkdtempSync(join(tmpdir(), "hearth-"));
    const external: string[] = [];
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (new URL(url).hostname === "127.0.0.1") return route.continue();
      external.push(url);
      return route.abort();
    });
    let child: ReturnType<typeof fork> | undefined;
    async function stop() {
      if (child && child.exitCode === null && child.signalCode === null) {
        const exited = once(child, "exit");
        child.kill();
        await exited;
      }
    }
    async function restart(demo = false) {
      await stop();
      child = fork("src/server.ts", demo ? ["--demo"] : [], {
        env: { ...process.env, TREE_HOME: home, PORT: "0" },
        execArgv: ["--disable-warning=ExperimentalWarning"],
      });
      const [url] = await once(child, "message", { signal: AbortSignal.timeout(30000) });
      await page.goto(String(url));
      await expect(page.getByLabel("Import GEDCOM")).toBeEnabled();
    }
    try {
      await restart();
      await use({
        restart,
        freshLibrary: async () => {
          await stop();
          rmSync(home, { recursive: true, force: true, maxRetries: 5 });
          home = mkdtempSync(join(tmpdir(), "hearth-"));
          await restart();
        },
      });
      expect(external).toEqual([]);
    } finally {
      await stop();
      rmSync(home, { recursive: true, force: true, maxRetries: 5 });
    }
  },
});
