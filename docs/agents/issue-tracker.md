# GitHub Issues

Publish issues and specs to `barnabyg/familyTree`. Prefer the connected GitHub app.
When using `gh`, check `gh repo view --json nameWithOwner` before filing the
first issue of a session. Stop if the target differs.

- Create issues with `gh issue create --title "..." --body "..."`.
- Fetch tickets with `gh issue view <number> --json number,title,body,labels,comments`.
- List open issues with `gh issue list --state open` and filter with `--label`.
- Use native sub-issues and blocking dependencies. If unavailable, put
  `Part of #<parent>` and `Blocked by: #<number>` at the top of the child issue.
- A ticket is unblocked when all blockers are closed.
- Use `gh issue edit` to add or remove labels. Post the reason with
  `gh issue comment` before closing with `gh issue close`.

**PRs as a request surface: no.**
