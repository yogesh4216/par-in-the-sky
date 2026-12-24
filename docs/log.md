# Work log

2026-12-24 — Task 1: Skeleton

- Built the Vite, TypeScript, Vitest, and single-file setup; added the offline title page with bundled fonts, run configurations, MIT license, short README, and GitHub Pages workflow.
- The first `npm run check` stopped at TypeScript error TS2882 for the stylesheet import. `src/vite-env.d.ts` added Vite's client declarations, and the next check passed.
- Verified that `dist` contains only `index.html`, with embedded font data and no external script or stylesheet URLs.
- Still open: the page could not be published or verified live because this workspace has no Git repository or remote. GitHub Pages must be enabled for GitHub Actions after the project is pushed.

2026-12-24 — Task 1 follow-up: keep private plan out of the repository

- Mistake: the task 1 `.gitignore` edit removed existing ignore patterns, including `PLAN.md`, leaving the private plan tracked in the initial commit.
- Restored the requested ignore patterns without removing existing entries, added the safeguard to `.junie/AGENTS.md`, and ran `git rm --cached PLAN.md`; the local plan file remains on disk.
- `npm run check` passed after the fix.
- Still open: task 2 has not started.