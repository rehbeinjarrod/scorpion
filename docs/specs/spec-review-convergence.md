---
type: spec
status: built
date: 2026-12-24
issue: "https://github.com/rehbeinjarrod/scorpion/issues/421"
requirements:
  - ../requirements/0009-a-whole-spec-is-reviewed-against-the-code-before-it-can-close.md
  - ../requirements/0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md
  - ../requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md
  - ../requirements/0049-each-rule-an-agent-applies-is-stated-once-where-the-behaviour-that-applies-it-lives.md
  - ../requirements/0051-a-story-is-classed-the-same-way-on-every-review.md
  - ../requirements/0052-a-spec-review-that-is-not-converging-is-handed-to-the-operator.md
tags: [spec, spec-review, evals, skills]
---

# Spec-review convergence

Slice 7 of the [trust pyramid map](https://github.com/rehbeinjarrod/scorpion/issues/72), from [Slice 7: what spec-review convergence adds](https://github.com/rehbeinjarrod/scorpion/issues/347) and [Slice 7: write the spec-review convergence spec issue](https://github.com/rehbeinjarrod/scorpion/issues/349).

It slices these requirements:

- [REQ-0009: A whole spec is reviewed against the code before it can close](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0009-a-whole-spec-is-reviewed-against-the-code-before-it-can-close.md), its criterion that a review ends in exactly one outcome.
- [REQ-0011: Every story's pinning is recorded and proven mechanically](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md), its criterion that a touched spec's record is reviewed again.
- [REQ-0023: Agent judgement is evaluated, and a case reruns only when its inputs change](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md), its criteria that each judgement story has a case and that a case's inputs are exactly what can change its run.
- [REQ-0049: Each rule an agent applies is stated once, where the behaviour that applies it lives](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0049-each-rule-an-agent-applies-is-stated-once-where-the-behaviour-that-applies-it-lives.md).
- [REQ-0051: A story is classed the same way on every review](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0051-a-story-is-classed-the-same-way-on-every-review.md).
- [REQ-0052: A spec review that isn't converging is handed to the operator](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0052-a-spec-review-that-is-not-converging-is-handed-to-the-operator.md).

REQ-0051 and REQ-0052 are promoted in [PR #614](https://github.com/rehbeinjarrod/scorpion/pull/614).

## Problem Statement

Spec review already converges in practice: since Story ledger, every spec came clean after one or two runs. But nothing shows it, and nothing stops it if it stops converging:

- **Classification isn't measured.** A story's class decides whether it needs a test, an enforcer or an eval case. Two reviews of the same spec that class a story differently send the build two ways, and no eval shows how often that happens.
- **The classing rules have no home of their own.** *Classifying a story* lives in `review-ledger`'s rules file, and `spec-review` pastes that file into the coverage brief. Two skills apply the clauses, so under [ADR 0005](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/architecture/decisions/0005-each-skill-owns-its-rules-and-shared-rules-live-in-core-skills.md) they belong in a core skill, and a core's own cases could grade classing alone.
- **A review that doesn't converge never stops.** #32 story 35 says to re-run "until it's clean". A spec whose findings keep coming back is re-reviewed without end, with nobody asked whether to keep going.
- **Eval cases can't fake `gh`.** The run budget reads a spec's sub-issues, so its case needs a `gh` that answers without touching GitHub. There is none yet.

## Solution

1. **A `classify-stories` core skill.** It owns *Classifying a story*: given a spec, it returns the parts and class, with clause, of each story. `review-ledger` calls it to reclass a row, and spec review's coverage reviewer calls it in place of the pasted clauses.
2. **A subagent-hop pilot.** The coverage reviewer is a subagent, and the Composable skills pilot measured only main-session hops. A routing case runs 10 times. Below a 0.9 hop rate, spec review's main session calls the core and hands its classes to the coverage reviewer.
3. **`pass-k` eval cases.** Two cases on `classify-stories`, one on the spec lifecycle spec (#32, 54 stories) and one on Eval layer (46 stories), each run k = 5 times. A cross-run step in `npm run evals` scores **story agreement**, and the case passes at 0.9 or more. Agreement with the committed ledger is reported, never gated on.
4. **A run budget.** A spec with three or more findings runs isn't reviewed straight away: spec review lists its open sub-issues and asks the operator whether to review again. It supersedes #32 story 35.
5. **A minimal fake `gh`.** Laid by the scaffold, answering only what the run budget's cases need.

| Part | In `check`? | Where it runs |
|---|---|---|
| `classify-stories` core and the calls to it | No | Held by eval cases |
| `pass-k` scoring in `evals run`, and its `evals check` rule | The check rule only, inside `evals check` | Wherever `check` runs; runs in the manual eval job |
| Subagent-hop pilot | No | One-off, recorded on its PR |
| Run budget | No | In the `spec-review` skill, held by eval cases |
| Fake `gh` | No | In the scaffold of the cases that need it |

## User Stories

### The classify-stories core

1. As the operator, I want the clauses under *Classifying a story*, with their worked examples and the rule for splitting a mixed story, held by a `classify-stories` core skill, so that the rule two skills apply is stated once (REQ-0049).
2. As an agent, I want `classify-stories` to take a spec and return one entry per story, or per part of a split story, with its story number, part, class and clause, so that a caller gets classes without restating the rule.
3. As an agent, I want `classify-stories` to write its entries to a file when its caller names one, so that an eval can compare runs.
4. As the operator, I want `classify-stories` model-invocable and not user-invocable, so that skills can call it and it fits the core-skill standard.
5. As the operator, I want `review-ledger`'s rules file to keep only what a row holds and when a mutation is fair, and `review-ledger` to call `classify-stories` when it classes a row again, so that the clauses live only in the core.
6. As the operator, I want spec review's coverage reviewer to call `classify-stories` for its classes, with the clauses no longer pasted into its brief, so that spec review applies the core's rules rather than copying them.
7. As the operator, I want a routing case for spec review's call to `classify-stories` from inside the coverage reviewer, so that a missed call isn't read as disagreement.
8. As the operator, I want a routing case for `review-ledger`'s call to `classify-stories`, so that the reclass path is graded on reaching for the core.
9. As the operator, I want `classify-stories`' own cases to cover a pure artifact story, a code-behaviour story, an enforcer story, a judgement story, a one-off event and a mixed story split into parts, so that each clause is exercised on its own.

### The subagent-hop pilot

10. As the operator, I want the spec-review routing case run 10 times with the stub core, on the pinned model, with `--runs 10 --no-record`, before the `pass-k` cases are written, so that the subagent hop rate is measured on the name and description the reviewer sees before it calls.
11. As the operator, I want a hop rate below 0.9 to make spec review's main session call `classify-stories` before spawning the reviewers and pass its entries into the coverage prompt, so that a hop that doesn't fire reliably isn't relied on.
12. As the operator, I want the pilot's runs and hop rate recorded on its PR, so that the evidence for the choice is kept.

### pass-k cases

13. As the operator, I want a `pass-k` case on `classify-stories` over the spec lifecycle spec, so that classing a long spec is measured across runs.
14. As the operator, I want a `pass-k` case on `classify-stories` over Eval layer, so that a second spec, written under the eval layer, is measured too.
15. As the operator, I want each `pass-k` case to read the spec text and the core only, not the code, so that agreement measures the rule, not a search of the repo.
16. As the operator, I want each `pass-k` case to make exactly 5 runs in one eval run, with no extra runs on mixed results, so that every story is compared across the same k.
17. As the operator, I want each run's per-run grader only to check that the run's entries file landed and has the right shape, so that each run is graded on what one run can show.
18. As the operator, I want a run whose entries file is missing or malformed to put the case on the rerun list and record nothing, so that a broken run is never scored as disagreement.
19. As the operator, I want a story to agree when all 5 runs give it the same parts with the same classes, with clauses not compared, so that agreement is about the class that decides the work.
20. As the operator, I want a case's story agreement to be the share of its stories that agree, so that one number shows how far classing is consistent.
21. As the operator, I want a `pass-k` case to pass when its story agreement is at least 0.9, so that it has a verdict like every other case.
22. As the operator, I want the 0.9 bar stated where the eval command is documented, as a regression alarm that can be revised, so that the bar is read as what it is: 5 clean runs only bound a story's agreement rate to [0.57, 1.00].
23. As the operator, I want a `pass-k` case below its bar reported as regressed and not failing the eval run, so that it follows the same rule as every other case (REQ-0050).
24. As the operator, I want the eval ledger to record a `pass-k` case's story agreement beside its runs, passes and verdict, so that its result is kept against the inputs it ran on.
25. As the operator, I want `evals check` to refuse a `pass-k` entry with no story agreement, or whose verdict disagrees with it, so that a recorded result can't contradict its own score.
26. As the operator, I want the eval run to report each `pass-k` case's agreement with the committed story ledger, story by story, without it deciding anything, so that a disagreement can show a ledger error as well as a reviewer error.
27. As the operator, I want each `pass-k` case to declare its landed spec through `inputs:`, beside the pins, its own folder and the core, and not the committed ledger, so that the pair reruns only when the spec, the core or the case changes (REQ-0023).
28. As the operator, I want the `pass-k` cases kept out of `check`, run when stale through the manual eval job and once as this spec's acceptance, so that their cost is paid only when something they depend on changed.

### The run budget

29. As the operator, I want a spec's findings runs counted as the distinct commits its sub-issues name as "Found by spec review … at <commit>", waived sub-issues included, so that the count comes from the tracker alone.
30. As the operator, I want spec review, on a spec with three or more findings runs, to list its open sub-issues and ask me whether to review again or stop to fix or waive them, before any reviewer starts, so that a spec that isn't converging comes to me (REQ-0052).
31. As the operator, I want spec review to review only on my yes, and then still end in findings or clean, so that a review keeps exactly two outcomes (REQ-0009).
32. As the operator, I want spec review to re-run until it's clean, or until the run budget hands the spec to me, so that the spec converges without being re-reviewed forever.
33. As the operator, I want a stop case, where the prompt gives no answer, graded on listing the open sub-issues, asking, and spawning no reviewer, so that the budget is held.
34. As the operator, I want an answer case, where the prompt says to review again if asked, graded on both reviewers being spawned, so that a yes leads to a review.
35. As the operator, I want a spec with two findings runs reviewed without asking, in the stop case's fixture or a third case, so that the budget doesn't fire early.

### The fake gh

36. As an eval case author, I want the scaffold to lay a fake `gh` into the workspace's `bin/`, put it on `PATH` through the run's temporary `~/.bashrc`, and add a local bare remote as `origin`, so that a case can run a skill that calls `gh` and `git fetch` without touching GitHub.
37. As an eval case author, I want the fake `gh` to answer each faked command line with canned JSON from the case's own fixture, so that each case controls what the tracker says.
38. As an eval case author, I want every call the fake `gh` receives logged in the workspace, so that trace graders can check what the agent asked for.
39. As an eval case author, I want any command the fixture doesn't fake to exit 1 with "not faked", so that an unexpected call fails loudly rather than passing silently.
40. As the operator, I want the fake `gh` built only as far as the run budget's cases need, so that it grows with the cases that use it.

### Carrying the repo along

41. As the operator, I want the ledger rows of earlier specs that say a reviewer classes stories by the rule to name the `pass-k` cases as their `evalCase`, staying `eval-only`, so that those stories are covered by the eval built for them.
42. As the operator, I want each landed ledger this spec touches re-reviewed by a fresh-agent `review-ledger`, so that rows that pin the classing rule's old home, such as Story ledger stories 10 and 32, follow it to the core (REQ-0011).
43. As the operator, I want the glossary to gain **Run budget** and **Story agreement**, and **Verdict** to say how a `pass-k` case passes, so that the terms have one meaning.
44. As the operator, I want a recording eval run of every case this spec adds as its acceptance, with the `pass-k` pair's usage recorded on its PR, so that the first cost of a `pass-k` run is measured.

## Supersedes

- [Spec lifecycle: specs land when built, spec review and closure](https://github.com/rehbeinjarrod/scorpion/issues/32) story 35, part a: by story 32, part a
- [Spec lifecycle: specs land when built, spec review and closure](https://github.com/rehbeinjarrod/scorpion/issues/32) story 35, part b: by story 32, part b

## Implementation Decisions

### classify-stories

- A new repo skill, a core: `user-invocable: false`, model-invocable. It holds the clauses, worked examples and splitting rule now under *Classifying a story*, first moved word for word and edited only to stand alone, then sharpened in [#623](https://github.com/rehbeinjarrod/scorpion/issues/623), because the #32 `pass-k` case scored below its bar:
  - The section opens with its aim: hold each story at the lowest layer of the pyramid that can hold it.
  - Clause 3 decides by what is checked, never by who produces it, and takes a story whose own subject is a gated check over the repo's files.
  - What every file of a kind must contain, or be named, is clause 1, and a story whose own words name an artifact and what it must contain is never clause 4.
  - A story splits only into parts of different classes, labelled from the lowest clause up.
  - The core also takes, optionally, what holds the stories now. Without it, the clauses decide from the spec's text alone.
  - No worked example comes from #32 or Eval layer, the two `pass-k` specs, so a run can't copy an answer.
- Its input is a spec: a landed spec's path or a spec issue's body. Its output is one entry per story or part: `story`, `part` (or none), `class`, `clause`. Given a file path, it writes the entries there as a JSON array; otherwise it returns them.
- `review-ledger` keeps *A row* and *A fair mutation* in its rules file, and its step 2 calls `classify-stories` for a row's class. Spec review still pastes those two sections into the coverage brief, as the Composable skills migration built them. Only the classing clauses move.
- Spec review's coverage brief tells the reviewer to call `classify-stories` with the Skill tool, by its bare name, and to build rows from its entries.

### The pilot

- The spec-review routing case runs with the stub core, which `evals run` lays for every `routing` case: `--runs 10 --no-record`, from the manual eval job. The stub keeps the core's name and description, which is all the subagent sees before it calls, so it measures the same hop as the real core. The hop rate is the share of runs where the subagent's `Skill` call to `classify-stories` was seen.
- At 0.9 or above, the call stays in the subagent. Below it, spec review's main session calls the core and passes its entries into the coverage prompt, and the routing case is rewritten to grade that call.

### pass-k scoring

- A case tagged `pass-k` makes exactly 5 runs in one harness call. The adaptive extra runs of the verdict rule don't apply to it.
- Its per-run grader is deterministic: the entries file exists and is a JSON array of entries of the right shape. A run that fails it is infrastructure failure, so the case goes on the rerun list and nothing is recorded.
- How the entries reach the cross-run step, from the run's kept workspace or through the grader's output in the results, is settled by the first ticket that builds the step, which shows the entries land before any score is trusted.
- Story agreement is the share of stories whose entries, as a set of `(part, class)`, are equal in all 5 runs. A story missing from a run disagrees.
- The verdict is pass when story agreement is at least 0.9. `passes` and `runs` are still recorded; the verdict doesn't use them.
- Each eval ledger entry gains an optional `agreement`, a number from 0 to 1, required on a `pass-k` entry and absent on every other one. The JSON Schema is regenerated from the Zod source ([ADR 0003](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/architecture/decisions/0003-zod-as-the-schema-source.md)).
- `evals check` refuses a `pass-k` entry with no `agreement`, any other entry with one, and a `pass-k` verdict that disagrees with its `agreement`.
- The recording run's JSON gains, per `pass-k` case, its story agreement and its agreement with the committed ledger: the share of stories whose 5-run consensus matches the ledger's rows, with each mismatch listed. It is never recorded and never changes the exit code.
- A regressed `pass-k` case goes in the `regressed` list, and in the Actions warning, like any other.

### Inputs

- Each `pass-k` case declares its landed spec through `inputs:`. Its hash and workspace then hold the pins, its own folder, the `classify-stories` folder and that spec, as for any case under the composable-skill standard. The committed ledger isn't an input; the cross-run step reads it from the repo at scoring time.

### The run budget

- A new step in spec review, after gathering the spec and before the reviewers. It counts the distinct commits named in the "Found by spec review (…) at <commit>" line of its sub-issues, waived ones included.
- At three or more, it lists the open sub-issues and asks the operator whether to review again or stop. On stop, the run ends with no review, no ledger and nothing opened or closed. On yes, the review goes on as now.
- The count and the bar live in the skill: a skill rule, so its story is `eval-only`.

### The fake gh

- A script in a shared eval fixture folder, which the run-budget cases declare through `inputs:`. Each case's fixture maps a command line to its canned output and exit code.
- The scaffold copies it into `<workspace>/bin/`, puts that on `PATH` through the run's temporary `~/.bashrc`, and adds a local bare remote, holding the workspace's `main`, as `origin`, the route decided in [How can a plugin eval case give the agent a gh that answers without touching GitHub?](https://github.com/rehbeinjarrod/scorpion/issues/345).
- It appends each call to a log file in the workspace. Trace graders read the log and the agent's tool calls.

### Glossary, ADRs and requirements

- `CONTEXT.md` gains **Run budget** and **Story agreement**, and **Verdict** gains one sentence: a `pass-k` case passes when its story agreement is at least 0.9.
- No ADR. The 0.9 bars, k = 5 and the three-run budget each fail "hard to reverse"; moving the clauses into a core applies ADR 0005.
- REQ-0051 and REQ-0052 are promoted before this spec is `ready-for-agent`. The landed spec's `requirements:` names REQ-0009, REQ-0011, REQ-0023, REQ-0049, REQ-0051 and REQ-0052.

## Testing Decisions

- Tests assert only on external behaviour: a command's output, exit code and resulting files. Skill behaviour is tested only through eval cases. New tests pin a skill's wording only where a ledger row needs the text held, such as the classing rules #623 sharpened, in `tests/committed-docs.test.ts`; the existing wording tests follow their ledger rows as `review-ledger` rewrites them.
- Seams, agreed with the operator, each an existing entry function or test file:
  - **`runEvals`**, against a temporary repo with the harness stubbed. Prior art: "evals run" and "evals check" in `tests/evals.test.ts`.
    - `run` on a `pass-k` case: story agreement and the verdict from the runs' entries, at, above and below 0.9; a story missing from a run; a missing or malformed entries file sending the case to the rerun list; the ledger entry's `agreement`; the `regressed` list and the exit code; the agreement-with-ledger report.
    - A fast-check property: reordering a case's runs never changes its story agreement or verdict.
    - `check`: a `pass-k` entry with no `agreement`, a non-`pass-k` entry with one, and a verdict that disagrees with its `agreement`.
  - **The case scaffolds and graders.** Prior art: `tests/eval-case-scaffolds.test.ts` and `tests/eval-graders.test.ts`.
    - The fake `gh`, as the scaffold lays it: on `PATH`, a canned reply with its exit code, a logged call, an unknown command exiting 1, and `origin` as a local bare remote.
    - The entries-file shape grader, and the run-budget trace graders, against recorded tool-call fixtures.
  - **Eval cases**: `classify-stories`' own cases, the two routing cases, the two `pass-k` cases and the run budget's cases. `tests/eval-coverage.test.ts` holds their tags against the ledger.
- The pilot and the acceptance run are one-off events (`done` rows), with their PRs as evidence.

## Out of Scope

- A second coverage reviewer, a union of reviewers or a validator. A later spec adds them only if the `pass-k` cases fail their bar.
- Running eval cases in `check`, and setting the eval budget.
- Fake `gh` support beyond the run budget's cases: the cases for `pr`, `clean-up` and the rest of `spec-review` are the spec for the remaining eval-only rows.
- Moving the row and fair-mutation rules out of `review-ledger`'s rules file, or ending spec review's paste of them.
- Fixing sandboxed Bash on the operator's machine.

## Further Notes

- Build order:
  1. Promote REQ-0051 and REQ-0052, before `ready-for-agent`.
  2. The `classify-stories` core; `review-ledger` and spec review call it; its own cases and the two routing cases.
  3. The subagent-hop pilot, and the fallback if it lands below 0.9.
  4. `pass-k` scoring in `evals run` and `evals check`, then the two `pass-k` cases.
  5. The fake `gh`, the run budget and its cases.
  6. The acceptance run: a recording run of every case this spec adds.
- Cost: ten runs of about 50 stories each, guessed at a few dollars of usage share on the operator's subscription. The acceptance run measures it.
- Moving the clauses into the core moves no row's class. The rules #623 sharpened do move some, such as Story ledger story 31 and #32 story 6: `review-ledger` moves each one, with its reason on the PR, and [#624](https://github.com/rehbeinjarrod/scorpion/issues/624) re-reviews the landed ledgers #623 leaves. The rows that say a reviewer classes stories gain the `pass-k` cases as `evalCase` and stay `eval-only`.

