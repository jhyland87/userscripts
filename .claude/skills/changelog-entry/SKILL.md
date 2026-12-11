---
name: changelog-entry
description: Add Keep a Changelog entries under [Unreleased] in the CHANGELOG.md of every package the current diff touches (each script, lib, tools). Use after finishing a change and before committing, when `pnpm release --dry` or CI reports a missing [Unreleased] entry, or when asked to update changelogs.
---

# Changelog entries

Every package has its own `CHANGELOG.md` in [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
format, with an `## [Unreleased]` section at the top. `pnpm release` moves that section under the
new version heading, so **never write a version heading yourself**.

Hand the drafting to the `changelog-writer` agent. Tell it the base (`main`, or `HEAD` for
uncommitted work), then review what it wrote.

## Rules

- One entry per user-visible change, in the package whose behavior changed. Use the subsections
  `### Added`, `### Changed`, `### Fixed`, `### Removed` and `### Security`, in that order, and
  include only the ones that have entries.
- Write for someone who installed the script: what they will notice, not which function changed.
  For example "Search now matches list names case-insensitively", not "Refactor `findNameMatch`".
- Tests-only, docs-only and tooling-only changes to a script need no entry.
- `lib/` changes go in `lib/CHANGELOG.md`. Add an entry to a script's changelog as well only if
  its behavior changed. Scripts that only re-bundle lib get an automatic "Rebuilt with updated
  shared library code" entry at release time.
- Keep entries to one line each where possible. No commit hashes, no dates.

## Check

```bash
pnpm release --dry   # fails listing any script whose own files changed without an entry
```
