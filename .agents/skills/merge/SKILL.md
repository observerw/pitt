---
name: merge
description: >-
  Merge the requested change in the Pitt Astro site repository (observerw/pitt)
  into main and verify the push. Use only when the user has explicitly
  requested merging or landing changes (for example the Merge Change action or
  a visible /merge invocation); not merely for reviews, preparation, passing
  checks, or skill installation.
disable-model-invocation: true
metadata:
  delta-action: land
---

# Merge

Merge the requested change in this repository into `main` and confirm the push
landed. This repository is `observerw/pitt` (GitHub, public), an Astro static
site deployed to GitHub Pages from `main` by
`.github/workflows/deploy-pages.yml` (trigger: `push` to `main`, job: build
`dist/`, then deploy). `main` has no branch protection or rulesets; all merge
strategies are allowed; no PRs have ever been used. History is linear. Follow
the repository's actual configuration if `gh` inspection shows different
repository settings: required checks, protection, or PR requirements from the
remote take precedence over the defaults below.

When invoked by the user's explicit merge request (Merge Change, `/merge`, or
equivalent wording), do not stop to ask whether they want to merge. Proceed
through the workflow below. Stop only for genuine blockers or unresolved scope.

## Workflow

1. **Preflight.** Inspect `git status`, current branch, and
   `git fetch origin main`. Identify the change to merge. If the worktree is on
   `main` with uncommitted changes, create a branch (for example
   `git switch -c delta/<slug>`) before committing so `main` is not modified
   directly. Preserve unrelated local changes; never `git stash -u` or discard
   files you did not author. If the requested change is ambiguous, stop and ask
   which commits/files to merge.
2. **Commit pending work if needed.** If the change is uncommitted, stage only
   the intended paths and commit with a descriptive message matching the
   repository's imperative subject style (see `git log --oneline`). If everything
   is already committed, skip this step. Do not open an interactive editor;
   pass `-m` messages.
3. **Local verification.** Ensure dependencies are installed with
   `bun install --frozen-lockfile` (the same command as `.agents/prepare` and
   the `Install dependencies` step in `.github/workflows/deploy-pages.yml`).
   Then run, from the repository root:
   - `bun run check` (`package.json` script `check`: `astro check`)
   - `bun run lint` (`package.json` script `lint`: `oxlint`)
   - `bun test` (runs the Bun test files such as
     `src/ai/relationships/analysis.test.ts` and
     `src/components/event-timeline/layout.test.ts`; documented in `README.md`)
   - `bun run build` (`package.json` script `build`: `astro build`; same
     command as the `Build` step in `.github/workflows/deploy-pages.yml`)
   All must pass for the change being merged. If a check fails on unrelated
   pre-existing problems, stop and report the failure; do not bypass or skip
   checks.
4. **Integrate with `main`.** Bring the branch up to date with
   `origin/main` by rebasing the change commits onto it (`git rebase
   origin/main`, non-interactive; `GIT_EDITOR=true` for commands that may open
   an editor). Then fast-forward `main` and push:
   `git push origin <branch>:main` or switch to `main`, `git merge --ff-only`
   the branch, and `git push origin main`. Do not force-push `main`; if
   `origin/main` has diverged in a way that requires a force-push, stop and
   report the blocker. Do not create a pull request; the repository does not use
   them and pushes to `main` deploy directly.
5. **Conflicts.** Resolve Git conflicts automatically when the intended result
   is clear from the surrounding code and the requested change. If intent is
   ambiguous, or resolution would risk overwriting unrelated work or requires a
   semantic design choice, stop and report the conflicting files and the
   conflict to the user and wait for their decision. Never silently discard
   either side.
6. **Verify landing.** Confirm with `git fetch origin main` and
   `git rev-parse origin/main` that the merged commit is on the remote `main`.
   When the change is unrelated to code (for example docs, skills, or other
   non-code files), do not wait for CI or the deploy workflow to finish; report
   success as soon as the push is confirmed on `origin/main`. Otherwise check
   that the deployment started if GitHub is reachable
   (`gh run list -R observerw/pitt --branch main --limit 1`); if the push
   succeeded but the workflow status cannot be read, report that the merge
   landed and the deploy status was not verified. Report success only after the
   push is confirmed on `origin/main`. If a genuine blocker prevents pushing,
   report that the changes have not merged and explain the blocker.

## Guardrails

- Never run `git push --force` or rewrite `main` history.
- Respect permission gates: if the environment denies a write or network
  access needed for the push, stop and tell the user what permission is
  missing rather than working around it.
- Do not merge if required checks (local or remote `gh`-reported required
  checks/protection) have not passed for the exact commits being merged.
- Keep the workflow non-interactive: never launch an editor, pager, or
  interactive rebase (`-i`).
