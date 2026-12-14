---
type: spec
status: built
date: 2026-12-10
issue: "https://github.com/rehbeinjarrod/scorpion/issues/321"
requirements:
  - ../requirements/0014-red-work-cannot-move-on.md
  - ../requirements/0018-generated-output-never-drifts-from-its-source.md
  - ../requirements/0025-results-are-reproducible-everywhere.md
  - ../requirements/0026-the-public-repo-is-hardened.md
  - ../requirements/0032-the-product-ships-as-a-plugin-that-installs-and-updates-cleanly.md
  - ../requirements/0038-apache-2-0-with-bundled-notices-shipped.md
tags: [spec, licensing, repo-settings, ci]
---

# Go public

Moved out of the [trust pyramid map](https://github.com/rehbeinjarrod/scorpion/issues/72) as a spec of its own, because the free Actions minutes are running short. Written from the grilling of [What does going public take, and what changes then?](https://github.com/rehbeinjarrod/scorpion/issues/268), on the research pooled in the local wiki project `projects/setting-the-repository-to-public.md`.

## Problem Statement

The repo is private on GitHub Free:

- **CI is running out of minutes.** The recent pace needs over twice the 2,000 free minutes a month, and Actions is blocked once they run out, which would also stop merges ([#265](https://github.com/rehbeinjarrod/scorpion/issues/265), [#266](https://github.com/rehbeinjarrod/scorpion/issues/266)). Standard runners are free for public repos.
- **CI binds at merge only by a sentence.** A private repo on GitHub Free can't have rulesets or required status checks, so the root `AGENTS.md` carries an interim merge rule that an agent has to remember.
- **Nothing says who may use the code.** There is no licence, so a public repo would stay under exclusive copyright, and the plugin's bundle ships MIT and ISC code without its notices.
- **Workflows pin actions by tag,** which GitHub advises against for public repos.
- **Going public lets anyone open issues and pull requests,** and the repo doesn't take outside contributions yet.
- **The free security tools are unused:** secret scanning, push protection, code scanning and private vulnerability reporting are free only once public.

Nothing in the history blocks the switch: a grep of every commit found no secrets or personal paths, every author email is a noreply address, and nothing under the research wiki beyond its rules file and dashboard was ever committed. The switch is one-way, since forks and copies stay once made.

## Solution

1. **Licence**: Apache-2.0 for the repo and the plugin, and the bundled packages' notices shipped beside the bundle.
2. **Harden the workflows**: every action pinned to a full commit SHA, held by a test.
3. **State the policy**: a line in `README.md` saying the repo takes no outside contributions and where to report a security problem.
4. **The switch**: the operator checks the history and their email setting, then makes the repo public.
5. **Settings wizard**: a script the operator runs once after the switch, which turns on the ruleset, the security tools and the contribution limits, and verifies each.
6. **Retire the merge rule**: the ruleset's required checks bind CI at merge, so the merge rule leaves `AGENTS.md`.

| Part | When | Held by |
|---|---|---|
| Licence and notices | Before the switch | `npm test`, `check:generated` |
| SHA-pinned actions | Before the switch | `npm test`, then GitHub's own setting |
| Policy line | Before the switch | `npm test` |
| History and email checks, the switch | Once, by the operator | Evidence on the issue |
| Settings wizard | Merged before, run after the switch | Its verified output |
| Merge rule retired | After the wizard run | The ruleset |

## User Stories

### Licence and notices

1. As the operator, I want the repo licensed under Apache-2.0, with the licence's full text in a root `LICENSE`, so that anyone may use the code once it is public, under terms I chose.
2. As a reader of the package, I want `package.json` to declare `"license": "Apache-2.0"` and still be private, so that tools read the licence and npm never publishes it.
3. As a plugin user, I want `plugin.json` to declare `"license": "Apache-2.0"`, so that the plugin says its licence where plugin tools look.
4. As a plugin user, I want a copy of the licence inside the plugin, so that the licence travels with the plugin, since installing it copies only the plugin's folder.
5. As a plugin user, I want the notices of every third-party package the plugin's bundles include shipped beside the bundles, so that the plugin meets those packages' licences.
6. As the operator, I want `npm run build` to write the plugin's licence copy and the notices file, so that neither is kept by hand.
7. As the operator, I want `check:generated` to fail when the plugin's licence copy or notices file differs from a fresh build, so that they can't drift from the licence or the bundles.
8. As an agent, I want a test to fail when the plugin's licence copy differs from the root `LICENSE`, or the notices file misses a package the bundles include, so that a wrong build is caught as well as a stale one.
9. As the operator, I want the plugin's `version` raised by a patch in the same PR, so that installed users pick up the licence.
10. As an agent, I want a test to fail when `LICENSE` isn't the Apache-2.0 text, or either licence field isn't `Apache-2.0`, so that the licence can't change by accident.

### Workflows

11. As the operator, I want every action in the repo's workflows pinned to a full 40-character commit SHA, with its tag in a trailing comment, so that a moved tag can't change what runs.
12. As an agent, I want `npm test` to fail on any `uses:` in a workflow that isn't pinned to a full SHA, naming the file and line, so that a tag pin is caught before GitHub refuses the run.

### Contribution policy

13. As an outsider reading the repo, I want `README.md` to say that the repo doesn't take outside contributions, that issues and pull requests are limited to collaborators, and to report a security problem through GitHub's private vulnerability reporting, so that I know what I can do.
14. As the operator, I want a test pinning that wording, so that the policy line can't go missing.

### The switch

15. As the operator, I want the history re-checked for secrets, personal paths and exposed emails on the latest `main` just before the switch, so that nothing private becomes public.
16. As the operator, I want to confirm my account blocks command-line pushes that expose a private email, so that no later commit exposes one.
17. As the operator, I want to make the repo public myself, after the PRs for stories 1 to 14 have merged, so that the one-way step is mine.
18. As the operator, I want [#266](https://github.com/rehbeinjarrod/scorpion/issues/266) closed at the switch, so that the minutes question closes when public runners make it moot.

### Settings wizard

19. As the operator, I want one script that walks me through every setting going public needs, and is safe to run again, so that I can apply them right after the switch and repeat a step that failed.
20. As the operator, I want the script to verify each setting by reading it back after setting it, and print what it found, so that its output is the evidence each setting's story needs.
21. As the operator, I want a ruleset on the default branch that forbids deleting it and force-pushing to it, and requires a pull request needing no approvals, so that every change to `main` arrives through a PR.
22. As the operator, I want the ruleset to require `check (22.18)` and `check (24)`, reported by the `github-actions` app, without requiring the branch to be up to date, so that CI binds at merge, nobody else's status can satisfy it, and parallel PRs don't each need a re-run.
23. As the operator, I want the ruleset's bypass list empty, so that the rule binds agents and me alike.
24. As the operator, I want secret scanning and push protection turned on, so that a secret is found in history and refused on push.
25. As the operator, I want code scanning's default setup turned on, not as a required check, so that alerts reach the Security tab without blocking merges.
26. As the operator, I want private vulnerability reporting turned on, so that a researcher can report privately while issues are limited to collaborators.
27. As the operator, I want Dependabot alerts on, with security updates and version updates off, so that I learn of a vulnerable dependency without bot PRs.
28. As the operator, I want Actions to require SHA-pinned actions, and to require approval before a fork's workflows run for every external contributor, so that the pins hold and a lapse in the PR policy can't run outsiders' code unseen.
29. As the operator, I want pull requests and issues limited to collaborators, and Projects turned off, so that outsiders can't open them, without a limit that expires.

### Retire the merge rule

30. As an agent, I want the root `AGENTS.md` to drop the rule to merge a PR only when CI is green, and keep never pushing with `--no-verify`, once the ruleset exists, so that I'm not told what a check now holds.
31. As the operator, I want the merge rule's row in the conventions table to name the ruleset as its enforcer, so that the table shows what holds it.
32. As the operator, I want the two tests that pin the merge rule's wording removed and the `--no-verify` test kept, so that the tests match `AGENTS.md`.
33. As the operator, I want [Bind](https://github.com/rehbeinjarrod/scorpion/issues/137)'s ledger rows 25a, 25b and 27 to become `done`, with the wizard's run as evidence, so that its stories still say what holds them.

### Rollout

34. As the operator, I want this spec reviewed and closed through the spec-review loop, with its own ledger and mutations, so that it meets the same standard as the others.

## Implementation Decisions

- **No requirement and no ADR.** This is about where the repo is hosted, not the product. Going public is hard to reverse, but the switch isn't a trade-off made in this repo, and each setting can be changed back.
- **Licence:** Apache-2.0, with no `NOTICE` file. The bundled packages' MIT and ISC terms still ask for their notices in every copy, whatever the repo's own licence.
- **The notices file** is generated by the build from the bundled packages' own licence files, found through esbuild's metafile. It and the plugin's licence copy join the files `check:generated` compares, beside the schemas and bundles. The guard hook from [Shrink prose](https://github.com/rehbeinjarrod/scorpion/issues/267) already refuses hand edits under the bundles' folder.
- **The plugin's licence copy** lives at the plugin's root, where `claude plugin validate` looks for one.
- **SHA pins:** the test is an enforcer and joins the "Keep the repo green" feature's tests. The setting that requires them is turned on only after the switch, since it has no effect before.
- **The policy line** goes in `README.md` because `docs check` rejects `CONTRIBUTING.md` and `SECURITY.md` as file names, and this spec adds neither.
- **The settings wizard** is a bash script under `scripts/`, made with the `wizard` skill. Each step uses `gh` and the REST or GraphQL endpoint the research names: the issue policy only through GraphQL's `issueCreationPolicy`, the PR policy only through `pull_request_creation_policy`. It is merged before the switch but run after, because several endpoints refuse a private repo. It is not an npm script, not an entry point and not in the feature map, and no test drives it.
- **The ruleset** targets `~DEFAULT_BRANCH` with `deletion`, `non_fast_forward`, `pull_request` with no required approvals, and `required_status_checks` on `check (22.18)` and `check (24)`, each with the `github-actions` app's `integration_id`, strict mode off. `history check` and `specs closure` run as steps in that job, so they bind with it.
- **The owner bypass is unproved.** Whether an empty bypass list binds a personal repo's owner is unverified, and proving it needs a deliberately red PR. That waits until outside contributors are on the roadmap. The merge rule's retirement rests on the ruleset existing.
- **Retiring the merge rule** is one PR touching `AGENTS.md`, the conventions table, `tests/committed-docs.test.ts` and Bind's ledger. The landed `bind.md` doesn't change.
- **The order is fixed:** licence and notices, workflows and policy line, the wizard, then the operator's checks and the switch, the wizard run, and last the merge rule. Slicing into tickets is left to `to-tickets`.
- **Off the map:** close #268 pointing here, add a resolved line to #72 saying going public left the map, and drop "planned for the end of Shrink prose" from #267. The wiki project's `goal` moves to this issue.

## Testing Decisions

- Tests check what the committed files say and what the build produces, never how the build works.
- **Committed files, read in place:** `LICENSE`, both licence fields, every workflow's `uses:` lines, and the `README.md` policy line. Prior art: `tests/committed-docs.test.ts` and `tests/weekly-workflow.test.ts` read committed docs and workflows; `tests/plugin.test.ts` reads `plugin.json`.
- **Generated files:** `check:generated` holds freshness for the licence copy and notices file. A plugin test checks that the copy equals the root `LICENSE` and that the notices file names each third-party package the bundles include.
- **One-off events:** the history and email checks, the switch, every setting and the ruleset are `done` in the ledger, with the issue comment or the wizard's verified output as evidence.
- **Bind's ledger:** rows 25a and 27 lose their tests and mutations and become `done`; 25b, `eval-only` today, becomes `done` on the same evidence. The `--no-verify` row is unchanged.

## Out of Scope

- `claude plugin validate --profile directory`, a plugin icon, and submitting to the plugin directory or any marketplace.
- An interaction limit, which lapses after six months.
- `SECURITY.md`, `CODEOWNERS` and `CONTRIBUTING.md`, and widening `docs check`'s name allowlist for them.
- Dependabot security or version-update PRs, and a `dependabot.yml`.
- Dependency review.
- Strict required checks.
- Proving that an empty bypass list binds the owner.
- Rewriting history, editing old issues, and deleting old workflow runs. Log retention stays at the default 90 days.
- What CI gives up until the switch, the rest of #266. The switch lands before the first weekly run on 13 December.

## Further Notes

- The switch makes the 334-commit history, 273 workflow runs with their artifacts, and every issue and PR public. A scan of issue and PR text found no credentials or emails. #266 mentions another private repo of the account without naming it, and stays as it is.
- After the switch, CI time is re-measured on public runners, which are larger.

