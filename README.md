# Hearth

Local family archive for UTF-8 lineage-linked GEDCOM 5.5.1 (up to 32 MiB per file). With Node.js 24.13 or later in the 24 series and PowerShell 7, run from the repository root:

```powershell
npm.cmd ci && npm.cmd run demo
```

Open http://127.0.0.1:4317. A new library starts with the synthetic Vale family (three people, one family). Import a GEDCOM, switch projects and import the same bytes again to reopen the original. Restart to check the last selection. Stop with Ctrl+C. Installation needs network access. Once installed, `npm.cmd run demo` works offline. For an empty initial library use `npm.cmd run build && npm.cmd start`.

The loopback server stores full exports in unencrypted SQLite under `~/.hearth`. Set TREE_HOME to use a separate folder. Use a trusted local account. Keep personal files outside Git. The server only serves bundled assets and project data.

## Try the archive

1. Search for Vale. Use the birth dates and relatives to distinguish the two Claras. Search for Brooks to find the older Clara under her alternative name. Her timeline includes a residence in Leeds.
2. Expand the import diagnostics. The demo references a portrait but does not include its contents. Download the original GEDCOM and reimport that download. The app should offer to reopen the existing project.
3. Import a different export. A project switch clears the search and displays only the selected project’s records. A malformed import should leave the current project available.

The summary counts individual and family records, source records, citations (source occurrences outside the header and below record level) and media references (embedded or linked multimedia occurrences). Several references can point to one document. Files mentioned in the export are never retrieved. Dates and alternatives are displayed as recorded. This release does not adjudicate conflicts.

## Verification

Install dependencies and Chromium with `npm.cmd ci && npx.cmd playwright install chromium --only-shell`. Run `npm.cmd run verify` for Biome formatting and lint, strict TypeScript and static bug checks, isolated Playwright browser tests, npm audit and dependency checks, secretlint and the production build. This private application has no published package. Use `npm.cmd run check` and `npm.cmd test` for focused development.

Node 24.13 emits ExperimentalWarning when importing its built-in SQLite module. Only the server process (including the test server) disables this warning category to use the bundled database without native installation. Remove this option when the supported Node baseline stabilises SQLite.
