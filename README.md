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

## GEDCOM revision history

Version 0 is the exact original import, including for existing libraries. Hearth opens the latest version and uses it for timelines, searches and audits. Select a person and expand **Edit birth or death details** to correct one existing single-line date or place without nested fields. Check the line number and preview, give a reason and save. Values are limited to 240 UTF-8 bytes. Hearth records your wording without checking its historical accuracy. If another tab has saved a revision, reload before editing again.

Open **Revision history** above the directory. Compare any two versions, inspect individual changes or download any version as a standalone GEDCOM. Select an earlier version under **Compare from** to restore it. Review the proposed changes and give a reason. The restore creates a new version and keeps all later work. Journal entries and conclusions stay attached to their questions across versions. A question that disappears from the audit becomes accessible again if it recurs.

To try this in an isolated library, run from the repository root in a fresh PowerShell 7 terminal with Node.js 24.13 or later in the 24 series:

```powershell
$env:TREE_HOME = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()); npm.cmd ci && npm.cmd run demo
```

At http://127.0.0.1:4317 choose Arthur Vale. Change his 1839 birth to 1837 and enter a test reason. The conflict disappears. Compare versions 0 and 1, then restore version 0. The conflict returns in version 2 and version 1 remains downloadable.

## Find and fix

Hearth scans the current tree locally whenever you open it or save a revision. Expand **Find and fix** above the research queue. Review the counts and up to three examples per rule. **Fix all safe issues** applies all three rules, including any repeats revealed by formatting, until no safe fixes remain.

Before saving, Hearth reopens the proposed GEDCOM in memory. It checks the people, family links, evidence, date ranges and qualifiers against the previous version. If a check fails, nothing is saved. A successful run adds one revision with the full change list. Open **Revision history** to compare, download or restore the previous version.

For finer control, expand **Choose individual fixes instead**. This lists the first pass with everything selected. Choose **Clear selection** before filtering if you want to apply only one category. Selections carry across filters. **Apply selected fixes** saves the chosen changes in one revision.

For single-line birth and death fields, Hearth standardises familiar date formats with the same interpreted date range and trims excess spaces in places. It can omit a repeated name, birth or death within one person only when the entire entry matches, including ordered subfields, citations and notes. The first copy stays. Line numbers refer to the original file.

Under **Needs review**, select a finding to inspect the person. Hearth leaves conflicting facts, ambiguous dates, possible duplicate people and relationship decisions to you. A formatting change does not settle a conflict or establish historical accuracy.

To try it, use the isolated demo command above. Edit Arthur’s first birth date to `March 14, 1837` and save with a test reason. Check that Find and fix previews `14 MAR 1837`. Choose **Fix all safe issues**. Expect **Integrity checks passed**, a single new revision and the 1839 alternative still present. Restore the previous revision and the suggestion returns.

## Resolve conflicting dates

In **Find and fix**, expand a proposed birth or death under **Conflicting birth and death dates** to compare each event’s recorded date, citations and source locators. Untick any choices you want to leave open. **Resolve supported dates** saves the selected preferences in one reversible revision. This is a separate decision from **Fix all safe issues**.

Hearth ranks citations attached directly to each event. The highest rank is a resolved, non-tree source with recorded citation quality `QUAY 3`. Next come titles indicating registers, certificates, registrations or records for the relevant event. A matching index needs an exact day and a separately titled supporting record such as a census. FreeBMD and England and Wales indexes cannot win on that basis because registration periods may differ from event dates. Family trees and low-quality citations cannot win. Repeated pages do not add votes. Sources with the same title on competing dates are excluded from the ranking.

These are provisional preferences inferred from the export. Hearth cannot verify what an original document says or whether two collections are independent. Ties, weak support, ambiguous dates, missing source links, related chronology warnings and questions with journal entries or reviews stay for human judgement. Refresh after saving research to update the preview. Hearth checks for saved work again before applying choices.

The directory, chronology, coverage, duplicate search and research plans use the preferred event. Both dates and their evidence remain accessible on the timeline and under Evidence. GEDCOM exports add the custom line `2 _HEARTH_PREF Y` to the preferred event. Hearth recognises this on reimport. Other programs may ignore it and show all dates. **Revision history** gives the source rationale at the time of the choice. Restore the earlier version to undo the batch.

To try the feature in an isolated demo, run this command from the repository root in PowerShell 7 with Node.js 24.13 or later in the 24 series.

```powershell
$env:TREE_HOME = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()); npm.cmd ci && npm.cmd run demo
```

At http://127.0.0.1:4317 the synthetic demo has a census against a family tree, which stays unresolved. Download the original GEDCOM and make a test copy. In the copy change the source title `Synthetic census` to `Synthetic birth register` and import it. In **Find and fix**, check that Arthur’s 1837 birth is preferred over 1839. Apply the preference, inspect **Revision history**, then restore version 0. Both dates should return.

## Source Trust Register and supporting documents

Open **Source Trust Register** below Revision history. Each project has its own ratings. Review the site, record collection, default and limitations. Change the rating or **Automatic use**, then **Save source settings**. Under **Individual imported sources** you can override an individual GEDCOM source by ID. **Reset** clears that override when saved. Inspect the effective rating by expanding a citation in Evidence.

Hearth infers collections from titles. Very high, High and Unrated retain the event-specific evidence rules. Moderate caps a citation at corroboration. Lead only, Excluded or turning off Automatic use prevents a citation contributing to a new automatic preference. Excluding a provider also skips its online lookup. A high rating cannot make a registration quarter into a day of birth. Preferences keep the settings used when they were made. Changing a rating does not rewrite history.

After applying automatic fixes or resolving supported dates, open **Revision history → Supporting documents** on that revision. Select the exact change, enter a citation and attach a JPEG, PNG or PDF up to 12 MiB. Multiple records can support the same change. Images have previews. Download the original file from the revision or the corresponding event in Evidence. A rollback keeps the document on the historical change. Attaching a file does not interpret the image or change the preferred date. Files stay in the local unencrypted library and its backups, outside standalone GEDCOM exports. Keep your original files separately. Only attach documents you trust.

## Search for additional evidence

Open **Find and fix** and scroll to **Find additional evidence**. Hearth scans unresolved birth and death conflicts locally. It highlights dates later than baptisms or burials and looks for relevant citations attached elsewhere on the same person. Inspect the original record before relying on these clues.

**Search free archives** starts a network search. For people with a usable recorded name and dated death, Hearth sends given name, birth surname and an approximate year window to [WikiTree](https://github.com/wikitree/wikitree-api/blob/main/searchPerson.md). It checks up to 50 public results for matching names and an overlapping date for the other life event. For up to three candidate profiles it checks references for FamilySearch and probate links. For death conflicts with a UK place, it also searches [The Gazette](https://www.thegazette.co.uk/) using the recorded name and publication years through two years after the latest proposed death. It checks the first results page for name and estate terms. No account is needed for these searches. Viewing a linked record may require registration or payment.

For England and Wales death conflicts with a matching place in the timeline, Hearth also uses the [government probate service](https://probatesearch.service.gov.uk/) in a headless browser. It checks the ordinary calendar for each proposed death year and the following year from 1858, up to ten digital rows and a preview of the first historic page per year. This omits the separate military search. The service may change or be unavailable. Pages can contain unrelated namesakes. Confirm the place, family and death date. **Download calendar page** saves a PNG that you can attach to a revision. Saving a journal lead retains the reference only. Hearth never orders a will. The browser uses Playwright Chromium or installed Microsoft Edge. To install Chromium if needed, use the command under Verification.

[FreeBMD](https://www.freebmd.org.uk/terms.html), [FreeREG](https://www.freereg.org.uk/terms-and-conditions) and [FreeCEN](https://www.freecen.org.uk/terms-and-conditions) require manual searches. Hearth never submits their forms. Under **Search saved results**, follow the links and load permitted UTF-8 text, TSV or CSV files up to 2 MiB. Hearth matches first name, surname and a year within one year of the proposed dates on the same line, up to 12 leads per conflict. Use birth years in census extracts. The matcher does not infer dates from ages. Save leads before leaving this panel.

The providers receive the search terms and your IP address. The GEDCOM, journal and family links stay local. Leave the panel open. **Stop search** cancels remaining requests. Errors are shown separately from empty results. The search has limited coverage and a match may be a namesake. **Save lead to journal** logs a possible match against the question. Unsaved online results disappear on leaving the panel. No date is edited or selected by this search.

For a manual check, use the isolated demo launch command under **Resolve conflicting dates**. Import a GEDCOM with a death conflict. Compare the proposed dates under **Find additional evidence**. Start an online search if you want to share the listed details. Watch the progress count, save a lead, then reopen the corresponding question in the research queue. Expect a possible match in its journal and unchanged dates.

### Try a document and a search

From the project root in PowerShell 7 with Node 24.13 or later in the 24 series, run the following in a new terminal.

```powershell
$env:TREE_HOME = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()); npm.cmd ci && npm.cmd run demo
```

At http://127.0.0.1:4317 change Arthur’s first birth to `March 14, 1837`, save, then use **Fix all safe issues**. Attach a test image to the formatting change and download a backup. Restore that backup and check the image and citation in revision history. For an England or Wales death conflict, **Search free archives** checks the proposed death years and the following years. Compare family members and locations on each returned page before attaching it.

## Back up and restore a project

Choose **Download backup** for the selected project. Keep a copy somewhere separate from the computer. The **unencrypted** `.hearth` file contains the original GEDCOM, revision history, searches, evidence, conclusions and dated state changes. Referenced media files and unsaved edits are excluded. **Download original GEDCOM** still returns only the original export.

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

Version 6 adds project trust settings, rating overrides at the time of a date decision and supporting documents with version, original line, filename, citation, timestamp and base64 content. This format is used for new date decisions, custom settings or attached records. Versions 1–5 remain readable. Older Hearth installations cannot read version 6. Files count toward the 128 MiB total backup limit.

Version 5 backups include evidence-ranked date revisions. The `dates` marker identifies the batch and each `preference` change refers to an original event line. Hearth rechecks the ranking and export when restoring. Versions 1–4 remain readable. Older apps cannot restore version 5.

Backups containing **Fix all safe issues** use version 4. The `safe` marker identifies batches that Hearth recomputes and integrity-checks during recovery. Older apps cannot read version 4. Hearth can still restore versions 1–3.

Backups with individually selected repair batches and no safe runs use version 3. This adds an `automatic` marker for repair batches and a `block` marker for whole entries omitted or restored. Hearth verifies the changes against the earlier tree during recovery.

Projects with revisions use backup version 2. This extends version 1 with an oldest-first `project.history` array. Each entry stores the timestamp, reason, restored version number (null for manual edits) and changes with one-based original line numbers and before/after values. Older apps cannot read version 2. Projects without revisions still use version 1.

Version 1 is UTF-8 JSON with `format` set to `Hearth`, numeric `version`, `project` and `sha256`. The project stores its name, original bytes in base64 and oldest-first journal and review arrays keyed by research question. The checksum covers the UTF-8 bytes of `JSON.stringify(project)` in file key order. It detects accidental changes and cannot authenticate the sender. Only restore files you trust.

The backup limit is 128 MiB, including base64 overhead. The original GEDCOM limit is 32 MiB. Unsupported versions, damaged files and invalid entries are rejected before changing the library. Keep the version 1 sample unchanged when adding newer formats.

## Verification

Install dependencies and Chromium with `npm.cmd ci && npx.cmd playwright install chromium --only-shell`. Run `npm.cmd run verify` for Biome formatting and lint, strict TypeScript and static bug checks, isolated Playwright browser tests, npm audit and dependency checks, secretlint and the production build. This private application has no published package. Use `npm.cmd run check` and `npm.cmd test` for focused development.

Node 24.13 emits ExperimentalWarning when importing its built-in SQLite module. Only the server process (including the test server) disables this warning category to use the bundled database without native installation. Remove this option when the supported Node baseline stabilises SQLite.
