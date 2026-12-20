---
key: advanced.git-ci-for-testers
track: advanced
title: Git and CI/CD for testers
level: intermediate
minutes: 20
prerequisites: [manual.smoke-regression]
reviewed_by: null
reviewed_on: null
---
## In plain words

Developers keep code in **Git**, a system that records every change. **CI/CD** pipelines take each change, build it, run automated tests and deploy it to environments. A tester who can read a commit list and a pipeline result can answer questions like "is the fix in this build?" and "did the automated tests pass?" without waiting for someone else.

## Everyday analogy

A pharmacy's batch log and assembly line. Git is the log of every recipe change: who changed what and when. The pipeline is the line that mixes each batch, checks it, and only ships batches that pass. If a batch fails a check, the log tells you which recipe change caused it.

## Technical definition

- **Repository (repo)**: the project's files and their full history.
- **Commit**: one recorded change, with an ID (hash), author, time and message.
- **Branch**: a separate line of work, e.g. `feature/price-by-date`. **Merge / pull request (PR)**: bringing a branch's changes into the main line after review.
- **Tag / release**: a named point in history, e.g. `v3.2.1`.
- **CI (continuous integration)**: automatically build and test every change.
- **CD (continuous delivery/deployment)**: automatically deploy passing builds to environments, sometimes all the way to production.
- **Pipeline**: the ordered stages, e.g. build → unit tests → deploy to test → automated UI tests → deploy to UAT.

Jargon used above:
- **Build number / version**: what you write in a defect's Environment field so the fix can be matched to it.
- **Flaky test**: an automated test that sometimes passes and sometimes fails with no code change.

## Why QA cares

- "Is the fix deployed?" is answered by matching the fix's commit or PR to the build in your environment.
- A red pipeline before your test run tells you to wait, not to log defects.
- Flaky tests that everyone ignores hide real failures; QA should push for them to be fixed or removed.

## Real-world example (fictional)

A tester retests defect MC-412 in fictional "MediClaim Demo" and it still fails. Before reopening, they check: the defect links to PR #88, merged into `main` yesterday at 16:00. The UAT build shows version `3.2.1+build.517`, deployed yesterday at 14:00, two hours before the merge. The fix is not in UAT yet. Instead of reopening, the tester comments: "Retest pending: fix merged after the current UAT build."

## Guided steps

1. Find where your team's pipeline results are shown (e.g. a CI page in the code hosting tool).
2. Open the latest run for the main branch: which stages passed, failed or were skipped?
3. Find the version or build number shown in your test environment (often in the footer, an About page or a health endpoint).
4. For one fixed defect, find its PR or commit and when it was merged. Was it before or after the build you are testing?
5. Write the version in every defect's Environment field from now on.

If you want hands-on practice, this project's own repository has a history you can browse with `git log --oneline`.

## Practice

Your automated UI tests failed in the pipeline last night, but the same tests passed the night before and nothing changed in that area. List three possible causes and what you would check for each before raising a defect.

## Common mistakes

- Reopening a defect without checking whether the fix was deployed to your environment.
- Writing "latest build" in a defect instead of the version number.
- Treating a red pipeline as "someone else's problem" when your test run depends on it.
- Accepting permanently flaky tests; they teach everyone to ignore red.

## Sample ticket or test case

**Retest comment (draft)**

| Item | Value |
|---|---|
| Defect | MC-412 (fictional) |
| Fix | PR #88, merged to main 2026-01-14 16:00 |
| UAT build | 3.2.1+build.517, deployed 2026-01-14 14:00 |
| Result | Not retestable yet: fix not in UAT build |
| Next | Retest after next UAT deployment |

## Recap

- Git records every change; CI/CD builds, tests and deploys them.
- Match fixes to builds before retesting; always record the version.
- Read the pipeline before testing; push for flaky tests to be fixed.
