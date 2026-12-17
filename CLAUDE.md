# Bharat AI Office — working rules

## Versioning & fallbacks (required for every update)

Every update ships as a **new version**, and the version it replaces stays available as a **fallback**. Never edit, move or delete an existing version tag.

1. **Before changing anything**, confirm the current version is tagged: `git tag --sort=-v:refname | head -3`. The newest tag is the fallback for the work you are about to do. If the code you are starting from has no tag, tag it before you begin.
2. **Do the work** on the development branch (`claude/bharat-ai-office-prd-nqmqal`), never directly on `main`.
3. **Pick the next version number**: patch (`v1.3.1`) for fixes only, minor (`v1.4.0`) for features or visible changes, major (`v2.0.0`) for breaking data/API changes.
4. **Record it** in `CHANGELOG.md`: move the `[Unreleased]` entries under a new `## vX.Y.Z — YYYY-MM-DD — summary` heading, and note which version it falls back to.
5. **Tag and push**: `git tag -a vX.Y.Z -m "vX.Y.Z — summary"` on the release commit, then `git push origin vX.Y.Z`.
6. **Go live** only by merging to `main` (Vercel production tracks `main`; Railway's worker tracks the development branch). Before merging, refresh the `backup/<current production version>` branch so the live version is also kept as a branch.

### Database changes
Migrations must be additive and backward-compatible (add columns/tables, don't drop or rename in the same release), so that rolling the code back to the previous version still works against the new schema. Anything destructive gets its own later version, after the code no longer depends on the old shape.

### Rolling back to a fallback
- **Frontend (Vercel):** promote the previous production deployment in the Vercel dashboard (Instant Rollback), or reset `main` to the fallback tag's commit with a revert commit — never a force-push.
- **Worker (Railway):** redeploy the deployment built from the fallback commit in the Railway dashboard.
- **Code:** `git checkout vX.Y.Z` to inspect or rebuild any earlier version.

## Current versions
- `v1.2.0` — live in production (`main` @ `0efae1d`); also kept on branch `backup/v1.2.0`.
- `v1.3.0` — latest (redesign, Vercel Analytics, launch video, this policy); not live until merged to `main`.
