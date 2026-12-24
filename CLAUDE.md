# Bharat AI Office — working rules

## Versioning & fallbacks (required for every update)

Every update ships as a **new version**, and the version it replaces stays available as a **fallback**. Each version is frozen on its own `backup/vX.Y.Z` branch (and, where pushing tags is allowed, an annotated `vX.Y.Z` tag). Never move, rewrite or delete an existing `backup/` branch or version tag.

1. **Before changing anything**, confirm the current version is frozen: `git ls-remote origin 'refs/heads/backup/*'`. The newest `backup/vX.Y.Z` is the fallback for the work you are about to do. If the code you are starting from is not on one yet, create and push it before you begin.
2. **Do the work** on the development branch (`claude/bharat-ai-office-prd-nqmqal`), never directly on `main`.
3. **Pick the next version number**: patch (`v1.3.1`) for fixes only, minor (`v1.4.0`) for features or visible changes, major (`v2.0.0`) for breaking data/API changes.
4. **Record it** in `CHANGELOG.md`: move the `[Unreleased]` entries under a new `## vX.Y.Z — YYYY-MM-DD — summary` heading, and note which version it falls back to.
5. **Freeze it**: `git branch backup/vX.Y.Z <release commit> && git push origin backup/vX.Y.Z`. Also `git tag -a vX.Y.Z` and push the tag where allowed (cloud sessions' git proxy refuses tag pushes — the branch alone is enough there).
6. **Go live** only by merging to `main` (Vercel production tracks `main`; the Northflank worker tracks the development branch). The version being replaced in production is already frozen on its `backup/` branch from step 5 of its own release.

### Database changes
Migrations must be additive and backward-compatible (add columns/tables, don't drop or rename in the same release), so that rolling the code back to the previous version still works against the new schema. Anything destructive gets its own later version, after the code no longer depends on the old shape.

### Rolling back to a fallback
- **Frontend (Vercel):** promote the previous production deployment in the Vercel dashboard (Instant Rollback), or restore `main` to the fallback `backup/vX.Y.Z` commit with a revert commit — never a force-push.
- **Worker (Northflank):** redeploy the build from the fallback commit in the Northflank dashboard. Never run two workers against the same database at once — each resets the other's in-flight tasks on boot.
- **Code:** `git checkout backup/vX.Y.Z` to inspect or rebuild any earlier version.

## Current versions
- `v1.4.0` — **live in production** since 2026-12-24 (Nova chat, team of 20, bigger 3D office, Keys page); frozen on `backup/v1.4.0`.
- `v1.3.0` — previous production (`b637237`); frozen on `backup/v1.3.0`. **Fallback for v1.4.0.**
- `v1.2.0` — frozen on `backup/v1.2.0`.
