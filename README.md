# Hearth

On Windows, install Node.js 24.13 or later in the 24 series and double-click **run.bat** (or run `.\run.bat` from the repository root). The first launch installs dependencies over the internet. Hearth opens in your default browser. Keep the window open while using the app and press Ctrl+C there to stop it.

Local family archive for UTF-8 lineage-linked GEDCOM 5.5.1 (up to 32 MiB per file). With Node.js 24.13 or later in the 24 series and PowerShell 7, run from the repository root:

```powershell
npm.cmd ci && npm.cmd run demo
```

Open http://127.0.0.1:4317. A new library starts with the synthetic Vale family (six people, two families). Import a GEDCOM, switch projects and import the same bytes again to reopen the original. Restart to check the last selection. Stop with Ctrl+C. Installation needs network access. Once installed, `npm.cmd run demo` works offline. For an empty initial library use `npm.cmd run build && npm.cmd start`.

The loopback server stores full exports in unencrypted SQLite under `~/.hearth`. Set TREE_HOME to use a separate folder. Use a trusted local account. Keep personal files outside Git. The server only serves bundled assets and project data.

## Try the archive

1. Search for Vale. Use the birth dates and relatives to distinguish the two Claras. Search for Brooks to find the older Clara under her alternative name. Her timeline includes a residence in Leeds.
2. Expand the import diagnostics. The demo references a portrait but does not include its contents. Download the original GEDCOM and reimport that download. The app should offer to reopen the existing project.
3. Import a different export. A project switch clears the search and displays only the selected project’s records. A malformed import should leave the current project available.

The summary counts individual and family records, source records, citations (source occurrences outside the header and below record level) and media references (embedded or linked multimedia occurrences). Several references can point to one document. Files mentioned in the export are never retrieved. Dates and alternatives are displayed as recorded. Hearth flags questions for review and leaves the original claims intact.

## Follow a question back to its sources

For a separate test library, launch from the repository root with PowerShell 7 and Node 24.13 or later in the 24 series. This command creates a fresh temporary directory. Use a new terminal so your normal library setting is unchanged when you close it.

```powershell
$env:TREE_HOME = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()); npm.cmd ci && npm.cmd run demo
```

Open http://127.0.0.1:4317 and try these steps with the synthetic Vale family.

1. Select Clara Vale born in 1865. Compare the two parent claims under Evidence. A family membership records a relationship but does not independently establish it.
2. Under Ancestry, choose Arthur Vale. The path should lead from Clara to Arthur. Use Clara’s name to go back, or **Start here** to make Arthur the starting person. Choosing someone from the directory starts a new path.
3. Arthur’s birth years 1837 and 1839 disagree. Compare the two births under **Choose a claim**. Look for Household 12 in the synthetic census at Vale Local Archive and Entry 45 in the Vale Family Tree. A tree can provide a lead without being an independent witness.
4. Open **Chronology audit** and select Arthur to revisit his date findings from elsewhere in the project.

The explorer checks for cycles on the current path. You can still reach a shared ancestor through another branch. A parent-specific `_FREL` or `_MREL` takes precedence over a shared `PEDI` value. Unknown means the export supplied no recognised type. Imported roles alone do not establish a biological relationship.

Evidence groups citations by source and locator. Expand a group to check each origin. For a parent claim, only citations on the corresponding child-specific _FREL or _MREL field count as direct. Shared family and event citations remain clues. Tree labels are inferred from source titles and cannot identify every derivative source.

The audit runs locally across the whole project. It compares possible date intervals, allowing two years either side for approximate years. Overlap is compatible. Month names, ISO dates and unambiguous numeric dates are accepted. Ambiguous dates such as 03/04/1900 stay unknown. A parental age below 12 or above 60 is a prompt for review only when the link explicitly indicates biological parentage and the dates place the age outside those limits.

## Compare records and assess a branch

Use the fresh demo command above if your library already contains an older demo. Select Clara Vale born in 1865.

1. Under **Check a parent link**, choose Arthur. Without that link Clara would lose three ancestors in the imported tree — Arthur, Edith Stone (@I4@) and Walter Vale. This preview leaves the tree untouched. Shared ancestors still reachable by another route stay connected. A reachable cycle or a missing selected parent makes impact unavailable.
2. Open **Possible duplicates** in the directory. Compare the two Edith Stones. Both were born in Ripon and 1811 falls within the range for ABT 1810. Only @I6@ lists an occupation of weaver. Close the comparison. The two records stay separate. A match requires a normalised recorded name, overlapping birth dates and either a matching birthplace or a shared close relative’s record ID.
3. Open **Evidence coverage by generation**. Generation 0 is Clara. Generation 1 has two cited births across two people, one birth conflict and one directly cited parent link out of two. Expand generation 2 to see Edith’s tree-only citation and Walter’s unknown birth. The unconnected Edith does not count. Open a timeline to see a shortest route back to Clara.

Each person counts once at the nearest generation. Each recorded link counts at the child’s generation. Denominators include unknowns. A missing birth event, a broken parent reference or only unresolved direct citations produces an unknown. A recorded claim with no direct citation is a gap. Any usable direct citation counts, even on an alternative birth or in a family tree. Coverage measures documentation in this export and cannot establish truth.

## Prioritise research

Use the fresh demo command above. Select Clara Vale born in 1865 and open **Research queue**. The incompatible birth dates for Arthur come first. Switch to **Impact first** and open **Was Arthur Vale a parent of Clara Vale?** The missing direct citation deserves attention because three people depend on this link — Arthur, Edith (@I4@) and Walter. Choose **Back to questions** and filter by the Arthur branch to see the possible duplicate Edith records.

A pair belongs to the selected ancestry if either record is reachable. Select **Whole project** to include unrelated claims too. Opening the queue recalculates findings from the unchanged import. Questions begin open and unassessed. The default queue shows open questions. Use **Review state** to find deferred or resolved work.

## Plan a search and keep a journal

Use the same demo command and open the question about Arthur being a parent of Clara. Her 1865 birth has no recorded place. Choose **England and Wales** as a research hypothesis. Look for the FreeBMD birth index and FreeCEN household suggestions. Try widening **Date windows** to 1863–1867. Tick only the fields you want and choose **Copy selected terms**. Opening an archive is optional and sends no search terms or referrer. Anything you paste into a website is shared with that site.

Under **Research journal**, choose **Log a search**. Enter a collection and the terms checked, select **No matches** and save. Under **Add evidence**, record a source reference and explain why it supports or contradicts the claim. For conflicting dates, say which date you mean. The journal keeps both sides. Close and reopen the question. The search plan resets, but saved searches and evidence remain attached to this claim. To test a restart, stop with Ctrl+C and run `npm.cmd run demo` again in the same terminal so the library stays the same.

The journal is stored locally in the same unencrypted SQLite library. Downloading the original GEDCOM does not include journal entries.

## Review a conclusion

Use the fresh demo command under **Follow a question back to its sources**. Select Clara Vale born in 1865. Open **Research queue**, choose **Impact first** and open the question about Arthur being a parent of Clara.

1. Under **Research journal**, add a fictional baptism register entry naming a different father. Choose **Contradicts** and save the evidence.
2. Under **Your review**, select **Rejected**, explain your reasons and choose **Save conclusion**. The question stays open until you choose **Resolve question**. You can also defer a question while leaving the claim unassessed.
3. Stop with Ctrl+C and run `npm.cmd run demo` again in the same terminal. Refresh the page, select Clara again and open the queue. Filter by **Resolved**. The saved assessment and evidence should still be there. The imported link still has an impact of three.
4. Choose **Reopen question**, change the assessment to **Disputed** and explain why the register may refer to another Clara. Save again. **Review history** shows both conclusions and the intervening state changes, newest first.

Conclusions describe your judgement of the claim. For alternative dates, specify the date in your reasons. The local library keeps dated revisions separately from calculated findings. Neither the original GEDCOM nor its download includes reviews.

## Back up and restore a project

Choose **Download backup** for the selected project. Keep a copy somewhere separate from the computer. The **unencrypted** `.hearth` file contains the original GEDCOM, searches, evidence, conclusions and dated state changes. Referenced media files and unsaved edits are excluded. **Download original GEDCOM** still returns only the original export.

On another installation choose **Restore backup**, even in an empty library. Hearth checks the file and opens a new copy with its own project number. Restoring twice produces independent copies. Each file represents one point in time.

### Try recovery offline

From the repository root in a fresh PowerShell 7 terminal with Node.js 24.13 or later in the 24 series, launch a temporary empty library. Installation needs network access. Once dependencies are installed, omit the `npm.cmd ci &&` step to work offline.

```powershell
$env:TREE_HOME = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()); npm.cmd ci && npm.cmd run build && npm.cmd start
```

1. Open http://127.0.0.1:4317 and restore the synthetic `tests/v1.hearth` file. In **Research queue**, filter by **Deferred**. The birth question for Dana Rowan should have a tentative conclusion and a search with no matches.
2. Close the queue, download a backup and restore that download. Check that there are two projects. Reopen the question in the new copy. The first copy should still have it deferred.
3. With the second project selected, stop with Ctrl+C. Run `npm.cmd start` in the same terminal, refresh and confirm the second project is selected and the question is open.

### Format and limits

Version 1 is UTF-8 JSON with `format` set to `Hearth`, numeric `version`, `project` and `sha256`. The project stores its name, original bytes in base64 and oldest-first journal and review arrays keyed by research question. The checksum covers the UTF-8 bytes of `JSON.stringify(project)` in file key order. It detects accidental changes and cannot authenticate the sender. Only restore files you trust.

The backup limit is 128 MiB, including base64 overhead. The original GEDCOM limit is 32 MiB. Unsupported versions, damaged files and invalid entries are rejected before changing the library. Keep the version 1 sample unchanged when adding newer formats.

## Verification

Install dependencies and Chromium with `npm.cmd ci && npx.cmd playwright install chromium --only-shell`. Run `npm.cmd run verify` for Biome formatting and lint, strict TypeScript and static bug checks, isolated Playwright browser tests, npm audit and dependency checks, secretlint and the production build. This private application has no published package. Use `npm.cmd run check` and `npm.cmd test` for focused development.

Node 24.13 emits ExperimentalWarning when importing its built-in SQLite module. Only the server process (including the test server) disables this warning category to use the bundled database without native installation. Remove this option when the supported Node baseline stabilises SQLite.
