---
type: spec
status: built
date: 2026-12-29
issue: "https://github.com/rehbeinjarrod/scorpion/issues/707"
requirements:
  - ../requirements/0021-runs-leave-no-residue.md
  - ../requirements/0012-a-finished-ticket-is-carried-to-a-pr-and-tidied-after-merge.md
  - ../requirements/0031-commands-are-machine-readable.md
tags: [spec, clean-up, temp-sweep]
---

# Close the clean-up skill's gaps in what it sweeps

Slices these requirements:

- [REQ-0021: Runs leave no residue](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0021-runs-leave-no-residue.md), for what a test run's coverage data, a sealed eval folder and a killed `evals run` leave behind.
- [REQ-0012: A finished ticket is carried to a PR and tidied after merge](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0012-a-finished-ticket-is-carried-to-a-pr-and-tidied-after-merge.md), for what `clean-up` approves and reports.
- [REQ-0031: Commands are machine-readable](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0031-commands-are-machine-readable.md), for the sweep's output.

It follows [PR and clean-up](https://github.com/rehbeinjarrod/scorpion/issues/176), which built the sweep and the `clean-up` skill, and [Eval layer](https://github.com/rehbeinjarrod/scorpion/issues/346), whose story 46 widened the sweep to eval workspaces. The comments below hold the evidence as it was found, from 24 to 27 December 2026.

## Problem Statement

The `clean-up` skill leaves behind files this repo's own work creates, and its report doesn't say so. Its sweep, `npm run temp -- sweep`, removes only `scorpion-*` folders directly in the temp folder and the workspaces `evals scaffold` marks.

- **Coverage data is left, and fills the temp folder.** A test run with coverage writes its raw data to a `node-coverage-*` folder, a name Node picks, so the sweep passes over it. A run that is killed leaves the folder. On 24 and 25 December twelve of them held about 0.9 GB of a 1.7 GB in-memory `/tmp`, and on 27 December six held about 560 MB. Both times the user's quota on `/tmp` ran out, and `npm run check` failed with `errno -122` in tests that had nothing wrong, with a real failure hidden among them.
- **The sweep can't remove a sealed folder.** `claude plugin eval --keep-temp` seals each run's folder: read-only, with a folder inside that no one can open. The tests' fake `claude` does the same. `evals run` makes such a folder writable before removing it, but the sweep doesn't, so one a killed run left fails every later sweep with `EACCES`, and the sweep exits 1 each time. On 25 December the operator removed one by hand.
- **A killed `evals run` leaves a folder the sweep never looks at.** A real run makes its `.scorpion-evals-*` folder in the home folder, because the sandbox denies writes to `/tmp`. The sweep reads only the temp folder.
- **Nothing shows the temp folder filling.** The first sign is a check that fails with an error naming neither the quota nor what fills it.

## Solution

A test run keeps its coverage data in a `scorpion-coverage-*` folder of its own and removes it when it ends, so nothing of ours is left directly in the temp folder under Node's own `node-coverage-*` name, and what a killed run leaves is covered by the sweep's existing rule.

The sweep makes a folder it is about to remove writable first, also removes abandoned `.scorpion-evals-*` folders from the home folder, and prints how full the temp folder is. `clean-up` approves the wider sweep and reports that figure.

## User Stories

### Coverage data

1. As the operator, I want `npm test` to keep its coverage data in a `scorpion-coverage-*` folder directly in the system temp folder, so that the sweep's rule for `scorpion-*` folders already covers what a killed run leaves.
2. As the operator, I want each test run to make a coverage folder of its own, so that two runs at once, such as mine and the `Stop` hook's, don't mix their data.
3. As the operator, I want the run to remove its coverage folder when it ends, whether the tests passed or failed, so that a finished run leaves nothing.
4. As the operator, I want the run to remove its coverage folder when it is stopped by a signal it can catch, so that a `Stop` hook cancelled at its time limit leaves nothing.
5. As an agent, I want `npm test` to pass the tests' output through and exit with their exit code, so that every caller reads it as before.
6. As the operator, I want the coverage floors to stay as flags in the `test` script in `package.json`, and a run below one still to fail, so that the rule to raise them only by hand points where it always has.
7. As an agent, I want `npm test -- --help` to print the usage and do nothing else, so that the command follows the repo's rule for commands.
8. As an agent, I want `node --test tests/<name>.test.ts` to run one test file as it does today, so that the quick loop doesn't change.

### Sealed folders

9. As the operator, I want the sweep to make a folder it is about to remove writable first, with everything inside it, so that a sealed eval folder goes like any other.
10. As the operator, I want the sweep to change the permissions only of folders I own, so that it never loosens another user's files.
11. As the operator, I want the sweep to change no permission through a symbolic link, so that nothing outside the folder being removed is touched.
12. As the operator, I want the sweep to change the permissions of nothing it then leaves in place, so that a folder too young to remove, or not mine, stays exactly as it was.
13. As an agent, I want a folder that still can't be removed reported with its reason, and the sweep to exit 1, so that a new kind of leftover shows as it does today.

### The home folder

14. As the operator, I want the sweep to remove only `scorpion-*` folders directly in the temp folder, the workspaces `evals scaffold` marked under it, and `.scorpion-evals-*` folders directly in the home folder, so that a killed `evals run` is covered and nothing else in either place is touched.
15. As the operator, I want a `.scorpion-evals-*` folder to go only when I own it and it is a folder, not a file or a symbolic link, so that the home folder gets the same care as the temp folder.
16. As the operator, I want a `.scorpion-evals-*` folder's age taken from the newest change to anything in it, and the folder left until that is an hour old, so that a long eval run still working inside it isn't broken.
17. As the operator, I want a folder inside it that can't be opened to count by its own last change, so that a sealed run's folder has an age without the sweep unsealing something it may then leave.
18. As an agent, I want the home folder's removals and failures in the same lists as the temp folder's, each by its full path, so that the report needs no second shape.
19. As an agent, I want the sweep to carry on with the temp folder when the home folder can't be read, and say so in its output, so that one doesn't block the other.

### Seeing the temp folder fill

20. As an agent, I want the sweep to report as JSON the folders it removed, those it couldn't remove with the reason for each, and the used and total space of the file system holding the temp folder after the sweep, and to exit 1 when it couldn't remove one, so that I can report the result without guessing.
21. As the operator, I want the space left out, and the sweep still to succeed, when the system can't give it, so that the figure never fails a clean-up.

### The clean-up skill

22. As the operator, I want starting `clean-up` to approve the removal of the eval folders the sweep finds in the home folder, by name, along with the temp folders, so that its opening approval still lists every deletion it makes.
23. As the operator, I want `clean-up`'s report to say how full the temp folder is after the sweep, so that I see it filling before a check fails.
24. As the operator, I want the report to say that this figure is the file system's, not my quota on it, so that I don't read a half-full folder as safe.

### Docs

25. As an agent, I want `temp sweep --help` to describe the home folder, the permission change and the space figures, so that I can use the command without reading the source.
26. As an agent, I want the commands table in the root `AGENTS.md` to describe `npm test` and the sweep as they now are, so that the table matches the tools.
27. As a reader, I want the feature map to list the test run's entry point and name the tests that pin these stories, so that the docs match the code.

## Supersedes

- [PR and clean-up](https://github.com/rehbeinjarrod/scorpion/issues/176) story 6: by story 14
- [PR and clean-up](https://github.com/rehbeinjarrod/scorpion/issues/176) story 10: by story 20

## Implementation Decisions

- **The test run becomes a command.** `npm test` is a thin script over an entry function, like the repo's other commands. The entry function makes the coverage folder, makes it the run's temp folder through `TMPDIR`, runs Node's test runner with the flags it was given, and removes the folder. Node 22.18 and 24.18 always write live coverage to a `node-coverage-*` folder they make in the temp folder, and copy it to a folder handed over through `NODE_V8_COVERAGE` only once the tests end, so handing one over would still leave a killed run's data where the sweep passes over it. The tests' own temp folders sit inside the run's folder too. (Corrected on 27 December 2026, while building #772: this decision first said to hand the folder over through `NODE_V8_COVERAGE`.)
- **A fixed folder name was rejected.** Two runs at once would share it, and the `Stop` hook often runs beside a build's own tests.
- **Sweeping `node-coverage-*` was rejected.** Every Node project on the machine uses that name, so the sweep would have to read each folder's data to tell ours apart.
- **The coverage folder uses the prefix the sweep already knows**, the one the tests' temp folder helper and the clones share, so no sweep rule is added for it. One a killed run leaves goes at the next sweep, once an hour old.
- **Code that runs a nested Node process keeps clearing `NODE_V8_COVERAGE`**, as the clone code does today, so a nested run never writes into the outer run's folder.
- **The permission change comes after the decision to remove.** Owner, kind and age are judged first, from what can be read without changing anything. Only then is the folder made writable, top down, skipping symbolic links and anything another user owns.
- **The home folder is an input to the sweep's entry function**, beside the temp folder, the time and the user id, defaulting to the real one.
- **The eval folder's name comes from the constant `evals run` makes it with**, so the two can't drift.
- **Two age rules stay, on purpose.** A `scorpion-*` folder in the temp folder keeps PR and clean-up story 8's rule, its own last change. The home folder's eval folders take Eval layer story 46's rule, the newest change inside, because an eval run can work for more than an hour without touching the top of its folder.
- **Space is two numbers of bytes, used and total**, read from the file system that holds the temp folder. A user quota is not visible this way, and the skill's report says so.
- **The sweep's exit codes don't change**: 0, 1 when a folder couldn't be removed, 2 when the temp folder can't be read.
- **`clean-up` needs no change for branches.** The repo's "Automatically delete head branches" setting was turned on on 27 December 2026. Step 4 already reads a remote branch that is gone as done.
- **No ADR.** Each of these is cheap to reverse.

## Testing Decisions

A good test here drives a command's entry function against temporary folders and asserts only on its output, its exit code and the files left. None reaches into a helper.

Three seams, agreed with the operator on 27 December 2026:

- **The sweep command, an existing seam.** `runTemp` with `sweep`, as `tests/temp-sweep.test.ts` drives it, with one temporary folder standing in for the temp folder and another for the home folder. It covers stories 9 to 21. The sealed folder is built as the fake `claude` in `tests/evals.test.ts` builds one. The tests that need another user's folder, or a folder that can't be removed, follow the ones already in that file.
- **The test run, a new seam.** The new entry function, driven with a temporary folder as the temp folder and a small generated test file, as `tests/temp-folder.test.ts` runs generated test files. The generated test records the coverage folder Node gave it. The tests assert that it was inside a `scorpion-coverage-*` folder directly in the temp folder, that the `scorpion-coverage-*` folder is gone after a passing run, a failing run and a run stopped by a signal, that the exit code and output pass through, and that a run below a floor fails. It covers stories 1 to 7.
- **The `clean-up` skill's text, an existing seam.** `tests/clean-up-skill.test.ts` reads the skill file and asserts on its sentences. It covers stories 22 to 24. The skill has no eval cases, and this spec adds none.

Stories 8, 25, 26 and 27 are held by the tests that already check the help of every command, the commands table and the feature map.

## Out of Scope

- **Branches.** The `evals-ledger-*` branches of merged PRs are now GitHub's to delete. A branch merged before 27 December 2026, a local branch with no PR, and the branch of a PR closed without merging stay the operator's to decide, as `clean-up` step 5 lists them.
- **The `Stop` hook's time limit**, and making the check it runs shorter. The evidence that a cancelled hook run is what leaves the folders is in the comments, and is passed to [#742](https://github.com/rehbeinjarrod/scorpion/issues/742).
- **A check that warns when the temp folder is near its quota.** Story 23 shows the figure at clean-up only.
- **`node-coverage-*` folders already in the temp folder**, and any that another project leaves. The operator removes the old ones by hand, once.
- **Anything else our commands might leave.** The temporary folders the code makes today are the clones, the tests' own, the eval folders in the temp and home folders, and coverage data. All are covered once this is built.

## Further Notes

- The sealed-folder failure was reproduced on 27 December 2026: a `scorpion-*` folder holding a read-only folder with an unopenable one inside came back under `failed`, with `EACCES: permission denied, rmdir`.
- Story 4 follows from the evidence that a cancelled hook run leaves the folders. The operator agreed it on 27 December 2026, after the rest of the grilling.



