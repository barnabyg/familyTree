import { defineConfig } from "@playwright/test";
import { buildSync } from "esbuild";
// Playwright forces colour in workers, which conflicts with inherited NO_COLOR.
delete process.env.NO_COLOR;
buildSync({ entryPoints: ["src/app.tsx"], bundle: true, minify: true, outdir: "dist" });
export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  maxFailures: process.env.CI ? 1 : 0,
  timeout: 90000,
  expect: { timeout: 15000 },
});
