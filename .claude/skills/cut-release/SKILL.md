---
name: cut-release
description: Cut a release of the userscripts — run pnpm release, review which scripts were bumped and why, and push the tag that publishes every .user.js to GitHub Releases. Manual only.
disable-model-invocation: true
---

# Cut a release

A release always publishes **every** script, so each one's
`releases/latest/download/<name>.user.js` link keeps working. Only scripts whose build output
changed get a new `@version`. The rest are uploaded byte-identical, and userscript managers
don't update them.

## 1. Preflight

Run these on a clean `main` that is up to date with the remote:

```bash
git status                      # clean tree
pnpm install
pnpm type-check && pnpm lint && pnpm test
pnpm release --dry
```

Have the `release-checker` agent summarize the dry run: which scripts bump, why (their own code
or the shared lib), the new versions, and any missing changelog entries. Fix missing entries
with `/changelog-entry`.

## 2. Release

```bash
pnpm release                         # patch bumps for every changed script
pnpm release --bump news-liberator=minor   # override the level for one script (repeatable)
```

This:

1. builds everything
2. bumps the changed scripts' `package.json` versions
3. moves their `[Unreleased]` changelog entries under the new version
4. rebuilds
5. rewrites `release-manifest.json`
6. commits `chore(release): …`
7. tags `release-YYYY.MM.DD` (or `.2`, `.3`, … for a second release on the same day)

Review the commit with `git show --stat HEAD`.

## 3. Publish

```bash
git push --follow-tags
```

The tag triggers `.github/workflows/release.yml`, which:

1. tests and builds
2. runs `verify-release` to check that every artifact matches the manifest
3. writes notes listing every script, its version, whether it changed and its SHA-256, plus the
   changelog sections
4. uploads all `*.user.js` files and `manifest.json`
5. checks the published assets' hashes

If publishing fails after the tag is pushed, fix the cause and re-run the workflow from the
Actions tab with **Run workflow** and that tag as the ref. Don't re-tag.

## First release

There is no manifest yet before the first release. Run `pnpm release --init` once to record the
current versions without bumping anything. Commit that, tag it, and push it:

```bash
pnpm release --init
git add release-manifest.json
git commit -m "chore(release): initial manifest"
git tag -a release-YYYY.MM.DD -m "Initial release"
git push --follow-tags
```
