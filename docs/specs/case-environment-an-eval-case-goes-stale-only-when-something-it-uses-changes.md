---
type: spec
status: built
date: 2026-12-27
issue: "https://github.com/rehbeinjarrod/scorpion/issues/730"
requirements:
  - ../requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md
  - ../requirements/0025-results-are-reproducible-everywhere.md
tags: [spec, evals, staleness]
---

# Case environment: an eval case goes stale only when something it uses changes

Slices these requirements:

- [REQ-0023: Agent judgement is evaluated, and a case reruns only when its inputs change](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md), its criterion that a case's recorded inputs are exactly the files that can change its run.
- [REQ-0025: Results are reproducible everywhere](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0025-results-are-reproducible-everywhere.md), for a result recorded against the files it ran on.

It answers the first question of [Decide when evals run, and what makes a case stale](https://github.com/rehbeinjarrod/scorpion/issues/728).

## Problem Statement

An edit to either CLI makes every eval case stale, including cases that never run it. The operator can't tell which cases a change really affects, so evals can't become part of an issue's proof.

- **One tool closure serves every case.** Every case hashes all the source of both CLIs, plus the repo's `package.json` and lockfile whole. Replaying the 59 merges from 19 to 26 December 2026, each against the one before, these inputs and the cases' own made 1,391 case results stale, and 12 merges made 88 or more stale at once.
- **What is hashed isn't always what is laid.** Hashing a case, laying its workspace and generating its eval plugin each work out its files separately. The 12 trigger cases mount every skill whole but hash only the descriptions, so another skill's body can change a run without making it stale.
- **Coverage tags count as inputs.** Adding a `spec:` or `story:` tag reruns a case whose run it can't change. That alone caused 36 of those stale results.
- **Some dependencies are accidents.** The `wiki-capture` skill points to a schema's source file, which is in the workspace only because a CLI happens to import it.
- **A result can be recorded against the wrong files.** A run takes every hash at its start but reads each case's files when its turn comes, and a full run takes about two hours.

## Solution

Each eval case has one **case environment**: everything that can change its result. It is built in one place. Its digest is the case's hash, and writing it out lays the run, so what is hashed and what is laid can't differ.

A case's environment holds only the CLIs that case uses, each as a bundle with its packages inside. In the same replay, that brings the 1,391 stale results down to 637, and leaving out coverage tags brings them to 601.

## User Stories

### The case environment

1. As the operator, I want a case's hash to be the digest of its case environment, so that anything that can change its result makes it stale and nothing else does.
2. As the operator, I want a case's workspace and eval plugin written from the same environment its hash is taken from, so that what is hashed is what is laid.
3. As the operator, I want the pinned model, judge model and `claude` CLI version in every case environment, so that changing a pin still makes every case stale.
4. As a skill author, I want editing a skill to make stale only the cases that mount it whole, and, when I change its front matter, the cases that mount its stub, so that I rerun no more than my edit can affect.
5. As the operator, I want a trigger case to mount its own skill, and the cores and skills it declares, whole, so that the skill it measures behaves as it does in the repo.
6. As the operator, I want a trigger case to mount every other skill as a stub with that skill's real front matter, so that every description still competes for the prompt and no unhashed text can change the run.
7. As the operator, I want a routing case to keep getting stubs of the cores it declares, so that it still measures only the call.
8. As the operator, I want a case's `spec:` and `story:` tags left out of its environment, so that recording what a case covers reruns nothing.
9. As the operator, I want the tags that decide how a case runs (`canary`, `trigger`, `routing` and `pass-k`) to stay in its environment, so that changing how a case runs makes it stale.
10. As the operator, I want a change to a case's prompt, graders or own workspace files to make that case stale, so that its result always matches what was asked and how it was graded.

### Results that match what ran

11. As the operator, I want `evals run` to rebuild a case's environment once the case has run and compare digests, so that a file edited during a long run is noticed.
12. As the operator, I want a case whose digest moved while it ran listed to rerun with that reason, and its ledger entry left unchanged, so that a result is never recorded against files it didn't run on.
13. As the operator, I want the other cases of that run still recorded, so that one edit doesn't waste the whole run.

### The CLIs a case uses

14. As the operator, I want each CLI laid as a bundle with its packages inside, at the path its source has in the repo, so that `npm run wiki` and `npm run specs` work in the workspace with no packages installed there.
15. As the operator, I want the CLIs a case gets worked out from the `npm run wiki` and `npm run specs` commands named in its prompt and in the skills it mounts whole, so that no list goes out of date.
16. As the operator, I want a case that declares the wiki's hooks to get the wiki CLI too, so that its hooks run.
17. As the operator, I want a case that uses neither CLI to get neither, so that no CLI change makes it stale.
18. As the operator, I want a change to one CLI to leave stale only the cases that get it, so that a change to `specs` never reruns the wiki cases.
19. As an agent changing a CLI, I want a change that leaves its bundle the same, such as to a comment or a type, to make no case stale, so that tidying code costs no runs.
20. As an agent running in an eval workspace, I want `npm run specs -- pinned` to run the workspace's own tests as it does in the repo, so that the ledger cases measure the skill and not a broken tool.
21. As the operator, I want the wiki CLI's eval bundle built by the same code as the plugin's, so that the wiki cases run the CLI the plugin ships.
22. As the operator, I want bundles built from the checkout as it stands, never read from the committed plugin bundle, so that a case's hash is right before anyone runs a build.
23. As the operator, I want `evals check` and `evals stale` to say why when a CLI can't be bundled, so that a broken import isn't mistaken for a fresh case.
24. As the operator, I want the workspace's `package.json` generated, holding only the module type and a script for each CLI laid, so that editing the repo's scripts or development packages makes no case stale, save through a pin or a bundle.
25. As an agent running in an eval workspace, I want a script that isn't laid to fail with npm's own "Missing script" error, so that I can see it isn't there.
26. As the operator, I want a package upgrade to make stale only the cases whose CLI bundles that package, so that an upgrade reruns no more than it has to.

### Dependencies on source files

27. As a maintainer, I want `wiki-query/answers-from-the-code` to declare the wiki CLI's source under `inputs:`, so that the agent still has the code its question is about.
28. As a maintainer, I want each case that mounts `wiki-capture` whole to declare the source schema that skill points to, so that the dependency is visible and no longer an accident.
29. As a maintainer, I want no case to declare the test reporter `specs pinned` needs, so that a detail of the CLI isn't repeated case by case.

### Knowing how it works

30. As an agent, I want `evals --help` to say what a case environment holds and how a case gets its CLIs, so that I can predict what a change makes stale.
31. As the operator, I want `evals --help` to say that the runner's own code is left out, so that I know to start a full run by hand after a runner change that matters.
32. As a reader, I want the feature map to describe the case environment and name the tests that pin it, so that the docs match the tool.
33. As a reader, I want the glossary to define **Case environment**, and **Stale case** by it, so that the terms mean one thing.

### Moving over

34. As the operator, I want every case run and recorded once after the rest of this spec has landed, and no full run before then, so that moving over costs one full run.

## Supersedes

- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 1: by story 1
- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 2: by story 15
- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 6: by story 14
- [Eval layer](https://github.com/rehbeinjarrod/scorpion/issues/346) story 12: by story 14
- [Eval layer](https://github.com/rehbeinjarrod/scorpion/issues/346) story 14: by story 1

## Implementation Decisions

- **One case environment module with a small interface.** One function builds a case's environment as a value: the paths and contents of its workspace and its eval plugin, and the pins. One operation digests it into the hash and one writes it out. `evals check`, `stale`, `scaffold`, `run` and `rehash` all go through it. It replaces the separate readings of a case's inputs in hashing, scaffolding and plugin generation.
- **What the environment leaves out.** The runner, the scaffold command's own steps and the fake `gh`'s git setup. Any file they lay from the repo is in the environment. Hashing their code would make every case stale on any runner edit.
- **Declared inputs and cores stay.** A case still declares what it reads beyond its skill, and the cores it calls. Only the CLIs are worked out for it.
- **One kind of stub.** Trigger cases use the stub routing cases already get for their cores.
- **Bundles are per CLI, not per subcommand.** Splitting by subcommand would save at most another 64 of the replayed stale results, nearly all from one merge, and would mean restructuring how both CLIs dispatch.
- **One bundler.** The plugin's build and the evals share one bundling function. Bundles for evals are built in memory, at about 60 ms each. This keeps to [ADR 0004](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/architecture/decisions/0004-run-typescript-directly-on-node-by-type-stripping.md), which allows bundling as a packaging step and not as a loader in development.
- **The `specs` bundle is two files.** `specs pinned` passes its test reporter to Node by path, so the bundler can't see it. The reporter is laid beside the bundle.
- **The workspace mark stays.** `temp sweep` recognises a workspace by a file inside its packages folder, so that folder remains, holding only the mark.
- **No change to the eval ledger's schema.** A case's entry still records one hash.
- **No rehash.** `rehash` refuses while any case is stale, and every case is, so moving over takes the one full run instead.
- **No ADR.** All of this is cheap to reverse.
- **Order.** The case environment comes first, then the bundles, since a bundle is laid and hashed as part of the environment.

## Testing Decisions

- **One seam: the `evals` command's entry function**, run against a temporary repo. A good test here changes a file in that repo and asserts on the command's output, its exit code and the files laid, never on how the environment is put together. The case environment module gets no tests of its own.
- **Staleness, through `evals stale`:** for each kind of case (plain, routing, trigger, with hooks, with the fake `gh`), changing the source of anything laid makes it stale, and changing anything else doesn't. One CLI's change leaves the other's cases fresh, and a comment leaves all of them fresh. This replaces the test that a change to `package.json`, the lockfile or either CLI makes every case stale.
- **Workspaces, through `evals scaffold`:** a workspace holds exactly its case's files, with no packages installed.
- **Plugins and mid-run changes, through `evals run`:** the fake `claude` the tests already use reports what it was given, and gains a way to edit a skill while its case runs. Tests that call the plugin generator directly move up to this seam.
- **The CLIs as laid, in this repo:** `wiki lint`, `specs check` and `specs pinned` each run in a scaffolded workspace. The `pinned` test must show a workspace test really ran, since a missing reporter shows only as a `test-not-run` finding. The laid wiki bundle is compared with the one the plugin ships.
- **Prior art:** the existing tests of `evals stale`, `evals scaffold` and `evals run`, and the two that run a CLI in a workspace scaffolded from this repo. `rehash` keeps its injected previous hash function, and the glossary keeps its own test.

## Out of Scope

- The other questions of [#728](https://github.com/rehbeinjarrod/scorpion/issues/728): the eval budget, what runs automatically, whether a stale case blocks a merge, and whether any case runs in `check`.
- Reporting which cases a branch made stale, and which part of the environment moved. This spec makes both possible, and they follow once those questions are settled.
- Running cases side by side.
- Narrowing a skill's own fan-out. An edit to `wiki-guard` still reruns the 74 cases that mount it whole, because it can change any of them.
- Keeping a case fresh when a CLI changed but its output didn't.

## Further Notes

- **A prototype showed bundles work.** In one wiki and one ledger workspace, seven `wiki` and `specs` commands gave the same output and exit code from the bundles as from the source, with no packages installed. The workspaces went from about 2,070 files to 15. The wiki bundle was byte-identical to the one the plugin ships.
- **How the cases split.** On 26 December 2026, story 15's and 16's rule gives 79 cases only the wiki CLI, 15 only the specs CLI, and 11 neither.
- **What the replay leaves out.** It didn't count cases a merge added, and it kept `package.json` and the lockfile in every hash, or their production part once tags were left out. So it doesn't show what stories 24 and 26 save.
- **The full run** costs about $38 by the ledger's recorded costs, which measure subscription usage, and takes about two hours. All 105 cases were already stale on 26 December 2026.
- **An esbuild upgrade** can change a bundle's bytes, and so make every case that gets a CLI stale.

