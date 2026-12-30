---
type: feature
status: current
date: 2026-12-16
tags: [feature, tooling, evals]
entry-points:
  - npm run evals -- check
  - npm run evals -- stale
  - npm run evals -- rehash
  - npm run evals -- scaffold
  - npm run evals -- fake-gh
  - npm run evals -- run
tests:
  - file: tests/evals.test.ts
    name: "lists every case with no result yet, each with its current hash, and exits 0, writing no file"
  - file: tests/evals.test.ts
    name: "a change to a case's own folder makes only that case stale"
  - file: tests/evals.test.ts
    name: "adding, changing or removing a spec: or story: tag makes no case stale, in a case.yaml or a prompt.md"
  - file: tests/evals.test.ts
    name: "a change to a canary, trigger, routing or pass-k tag, or to any other tag but spec: and story:, makes its case stale"
  - file: tests/evals.test.ts
    name: "lays a case without its spec: and story: tags, and otherwise as written"
  - file: tests/evals.test.ts
    name: "a change to a skill's folder makes only that skill's cases stale"
  - file: tests/evals.test.ts
    name: "a change to any skill's front matter also makes every trigger case stale, and one to another skill's body or other files leaves it fresh"
  - file: tests/evals.test.ts
    name: "a change to a core's rule makes only its own cases and the cases that run it in full stale"
  - file: tests/evals.test.ts
    name: "a change to a declared input makes only the cases that declare it stale"
  - file: tests/evals.test.ts
    name: "a change to what a CLI does, to the test reporter laid beside it, or to a package it bundles makes only the cases that get that CLI stale"
  - file: tests/evals.test.ts
    name: "a change to the wiki CLI's source no build has followed makes its cases stale, and evals scaffold lays a bundle of it, never the committed plugin bundle"
  - file: tests/evals.test.ts
    name: "a change to a comment or a type in either CLI or the test reporter makes no case stale"
  - file: tests/evals.test.ts
    name: "a change to a script or a development package in package.json, or to the lockfile, makes no case stale"
  - file: tests/evals.test.ts
    name: "a change to the pinned model, judge model or CLI version makes every case stale"
  - file: tests/evals.test.ts
    name: "nothing else makes a case stale: a rules file, a template, a file no CLI imports, a hook the eval plugin leaves out, a package no CLI bundles or a recorded result"
  - file: tests/evals.test.ts
    name: "lists a case changed since the merge base apart from one already stale there and unchanged since"
  - file: tests/evals.test.ts
    name: "lists a case stale at the merge base and changed again since as changed"
  - file: tests/evals.test.ts
    name: "lists a case that isn't at the merge base and has no result as changed"
  - file: tests/evals.test.ts
    name: "names a skill's folder as the cause, whether the case mounts it whole or as a stub"
  - file: tests/evals.test.ts
    name: "names the folder of a skill added or removed as the cause of a case that stubs every skill"
  - file: tests/evals.test.ts
    name: "names a CLI's entry script as its one cause, whichever of its source files changed"
  - file: tests/evals.test.ts
    name: "names the case's own folder as the cause of a change to its prompt, a grader or a workspace file"
  - file: tests/evals.test.ts
    name: "names a declared input as the cause, as the case declares it, when a file of it is changed, added or removed"
  - file: tests/evals.test.ts
    name: "names a declared input as the cause when a file of it that the case's own workspace covers is added or removed"
  - file: tests/evals.test.ts
    name: "names the settings file as the cause of a change to the wiki's hooks"
  - file: tests/evals.test.ts
    name: "names the file holding a changed pin as every case's cause"
  - file: tests/evals.test.ts
    name: "lists every cause of a case with more than one, sorted"
  - file: tests/evals.test.ts
    name: "gives new case as the only cause of a case that isn't at the merge base"
  - file: tests/evals.test.ts
    name: "gives no cause for a change to coverage tags, alone or beside another change"
  - file: tests/evals.test.ts
    name: "blames an edit to a case or a skill, not the unchanged input, skill, hooks or CLI it adds or uncovers"
  - file: tests/evals.test.ts
    name: "lists a case in neither list once the branch records a result for its current environment"
  - file: tests/evals.test.ts
    name: "counts uncommitted files and untracked ones git doesn't ignore"
  - file: tests/evals.test.ts
    name: "takes any ref, and compares with its merge base rather than the ref itself"
  - file: tests/evals.test.ts
    name: "lists a case as changed when a pin differs from the merge base's"
  - file: tests/evals.test.ts
    name: "compares with a base whose recorded results the ledger's schema no longer allows"
  - file: tests/evals.test.ts
    name: "lists a case moved only by a package upgrade as other, whether the package is an ES module or CommonJS"
  - file: tests/evals.test.ts
    name: "builds the merge base's environments from its clone, not the checkout, when the caller sets GIT_DIR, as a git hook does"
  - file: tests/evals.test.ts
    name: "exits 2 and says why on a ref that doesn't exist or shares no history, even with nothing stale"
  - file: tests/evals.test.ts
    name: "exits 2 and says why when the environments at the merge base can't be built"
  - file: tests/evals.test.ts
    name: "exits 2 and says why when the checkout's own environments can't be built"
  - file: tests/evals.test.ts
    name: "with no ref, prints its usage and exits 2"
  - file: tests/evals.test.ts
    name: "says in its help what each list holds, and what the comparison can't tell apart"
  - file: tests/evals.test.ts
    name: "says in its help what each kind of cause is"
  - file: tests/evals.test.ts
    name: "moves every case fresh under the previous hash function to its current hash, recording nothing else"
  - file: tests/evals.test.ts
    name: "refuses, naming each case stale under the previous hash function, and changes nothing"
  - file: tests/evals-workflow.test.ts
    name: "no workflow runs evals rehash"
  - file: tests/evals.test.ts
    name: "fails, naming the case, on a declared input git sees no file under or outside the repo, a skill declared in part, or a core that is no skill"
  - file: tests/evals.test.ts
    name: "fails and names a missing entry, an orphan entry and each bad tag"
  - file: tests/evals.test.ts
    name: "fails, naming the grader, on a regex grader on target: files whose fixed pattern matches a path the scaffold lays, which that target never lists"
  - file: tests/evals.test.ts
    name: "fails, naming the file, on a grader whose front matter isn't YAML or is missing, and reads only .md files as graders"
  - file: tests/evals.test.ts
    name: "fails, naming the grader, on front matter that holds --- before its closing line or closes with ..., which claude plugin eval cuts short or refuses"
  - file: tests/evals.test.ts
    name: "fails, naming the file, on a prompt.md whose front matter holds --- before its closing line or closes with ..."
  - file: tests/evals.test.ts
    name: "passes front matter that writes --- as -{3}, or has --- only in the body, or CRLF line endings, in a grader and a prompt.md"
  - file: tests/evals.test.ts
    name: "passes a ledger with an entry for every case and none other, and lists stale cases without failing"
  - file: tests/evals.test.ts
    name: "fails, naming the skill and file, on any file in a repo skill's folder that names AGENTS.md or CLAUDE.md, as a name or a path"
  - file: tests/evals.test.ts
    name: "fails, naming the case, on a declared input that is or holds a rules file"
  - file: tests/evals.test.ts
    name: "fails, naming its SKILL.md, on a core that sets disable-model-invocation: true, and counts a skill as a core only when another skill's body tells it to call that skill"
  - file: tests/evals.test.ts
    name: "fails, naming its SKILL.md, on a core that doesn't set user-invocable: false, and passes a skill no other skill calls without it"
  - file: tests/evals.test.ts
    name: "fails, naming the case, on a routing case that grades a call to a core it doesn't declare, or whose Skill grader's input_match can't be read"
  - file: tests/evals.test.ts
    name: "fails, naming the case, on a routing case with no tool_used grader on Skill grading a call to a core it declares"
  - file: tests/evals.test.ts
    name: "fails, naming the entry, on a case but the canary whose runs is neither 3 nor 5"
  - file: tests/evals.test.ts
    name: "gives a routing case a stub of each core it declares: the core's own front matter, and a body saying Reply `core called` and stop"
  - file: tests/evals.test.ts
    name: "lays only the stub of a core a routing case declares, even when it also declares the skill whole"
  - file: tests/evals.test.ts
    name: "lays exactly a case's set: a generated package.json, a bundle of each CLI it uses at its source's path, the test reporter beside specs, its declared inputs, the fixture wiki as docs/research, and no packages"
  - file: tests/evals.test.ts
    name: "gives a case each CLI whose npm command its prompt or a skill it mounts whole names, and the wiki CLI for the wiki's hooks, never one only a stub, a description or another script names"
  - file: tests/evals.test.ts
    name: "says in its help how a case gets its CLIs, and that a change to a CLI makes stale only the cases that get it or declare the file"
  - file: tests/evals.test.ts
    name: "for a plain, routing, trigger, hooks and fake gh case, a change to a file laid whole in its workspace or plugin makes it stale, and a change to any other doesn't"
  - file: tests/evals.test.ts
    name: "a file's executable bit, which a workspace keeps, is part of the case's environment, and its other permissions aren't"
  - file: tests/evals.test.ts
    name: "exits 2 and says why when a CLI can't be bundled"
  - file: tests/evals.test.ts
    name: "fails, naming each CLI that can't be bundled and why"
  - file: tests/evals.test.ts
    name: "holds a trigger case's own skill and its declared cores and skills whole, and every other skill as a stub with its real front matter"
  - file: tests/evals.test.ts
    name: "in this repo, holds every skill in .claude/skills for a trigger case, and the wiki's hook guard, hook lint and hook summary for a case that declares them, in git-ignored evals/plugin"
  - file: tests/evals.test.ts
    name: "says in its help what a case environment holds, and that the runner's own code is left out, so a runner change that matters needs a full run by hand"
  - file: tests/evals.test.ts
    name: "says in its help that spec: and story: tags are left out of a case environment, and the tags that decide how a case runs stay"
  - file: tests/evals.test.ts
    name: "generates the eval plugin before each case, with only that case in its eval folder"
  - file: tests/evals.test.ts
    name: "lays the wiki bundle a fresh build of the plugin ships, byte for byte, in this repo"
  - file: tests/evals.test.ts
    name: "gives a workspace on which npm run specs -- check passes, and specs pinned runs the workspace's own tests, with no packages installed, in this repo"
  - file: tests/evals.test.ts
    name: "gives a workspace where a script that isn't laid fails with npm's Missing script error"
  - file: tests/evals.test.ts
    name: "each case that mounts wiki-capture whole declares the source schema it points to, answers-from-the-code declares the wiki CLI's source, and none declares the test reporter"
  - file: tests/evals.test.ts
    name: "lays a case's overlay files over the base"
  - file: tests/evals.test.ts
    name: "gives a wiki on which npm run wiki -- lint passes with no packages installed, in this repo"
  - file: tests/evals.test.ts
    name: "runs the canary first, then the chosen case, with the pinned CLI and flags, and records both"
  - file: tests/evals.test.ts
    name: "on a failed canary, runs nothing else, records nothing and exits 1"
  - file: tests/evals.test.ts
    name: "names each scored grader that failed in any run of a canary that scores below 1"
  - file: tests/evals.test.ts
    name: "gives each run of claude a fresh TMPDIR in the home folder, outside /tmp, /var/tmp and /dev/shm"
  - file: tests/evals.test.ts
    name: "removes the TMPDIR it gave claude after a failed run too"
  - file: tests/evals.test.ts
    name: "keeps the traces and removes the run folders claude sealed with --keep-temp"
  - file: tests/evals.test.ts
    name: "copies each case's trace into the results folder before it removes the TMPDIR, after a failed run too"
  - file: tests/evals.test.ts
    name: "keeps a case's result when its TMPDIR can't be removed"
  - file: tests/evals.test.ts
    name: "says in its help where the run folder goes, and why"
  - file: tests/evals.test.ts
    name: "leaves a case unchanged and lists it to rerun when its run ends on an error, partial or skipped paid graders, or prints no result"
  - file: tests/evals.test.ts
    name: "records a case's passing runs and a verdict of fail at 0 of 3, beside the harness's score, lists it as regressed and exits 0"
  - file: tests/evals.test.ts
    name: "runs a case with 3 or 0 passing runs of 3 once, recording pass and fail"
  - file: tests/evals.test.ts
    name: "runs a mixed case 2 more times with --runs 2 and the same flags, and records both calls, passing at 4 of 5 and failing at 2 of 5"
  - file: tests/evals.test.ts
    name: "lists a mixed case to rerun, its entry unchanged, when its 2 extra runs end partial, on an error, with skipped paid graders, with no score or unreadable"
  - file: tests/evals.test.ts
    name: "runs a case no more when its first call didn't make 3 runs, whatever its passing runs"
  - file: tests/evals.test.ts
    name: "lists a case to rerun, its entry unchanged, when a skill it mounts is edited while it runs, and records the run's other cases"
  - file: tests/evals.test.ts
    name: "lists a case to rerun when a skill it mounts was edited while it waited its turn"
  - file: tests/evals.test.ts
    name: "lists a mixed case to rerun when its environment moves in its 2 extra runs, and starts no extra runs when it moved in its first 3"
  - file: tests/evals.test.ts
    name: "records nothing from the run when the canary's environment moves while it runs"
  - file: tests/evals.test.ts
    name: "records a case when a file outside its environment is edited while it runs"
  - file: tests/evals.test.ts
    name: "lists a case to rerun, saying why, when its environment can't be rebuilt after it ran"
  - file: tests/evals.test.ts
    name: "gives both reasons for a case that failed and whose environment moved while it ran"
  - file: tests/evals.test.ts
    name: "with --no-record, lists a case whose environment moved to rerun instead of measuring it"
  - file: tests/evals.test.ts
    name: "says in its help that a case whose environment moves during a run is listed to rerun"
  - file: tests/evals.test.ts
    name: "lists the case to rerun, scoring no agreement, when a file it lays is edited, or its spec deleted, while it runs or waits"
  - file: tests/evals.test.ts
    name: "with --no-record, never runs a mixed case again"
  - file: tests/evals.test.ts
    name: "says in its help that a mixed case runs 2 more times, and how the entry covers all 5"
  - file: tests/evals.test.ts
    name: "on GitHub Actions, prints a warning annotation for each regressed case, and none elsewhere"
  - file: tests/evals.test.ts
    name: "exits 1 when a case is listed to rerun, beside a regressed case"
  - file: tests/evals.test.ts
    name: "says in its help that a regressed case is only reported, and what fails a run"
  - file: tests/evals.test.ts
    name: "says in its help that a case's verdict is pass at 3 of 3 or at 4 or more of 5"
  - file: tests/evals.test.ts
    name: "fails, naming the entry, on a pass-k entry with no agreement, another entry with one, and a pass-k verdict that disagrees with its agreement, whatever its passing runs"
  - file: tests/evals.test.ts
    name: "passes a pass-k entry whose verdict follows its agreement, at the 0.9 mark and above, whatever its passing runs"
  - file: tests/evals.test.ts
    name: "fails, naming the case, on a pass-k entry whose runs isn't 5, and a pass-k case declaring other than one landed spec"
  - file: tests/evals.test.ts
    name: "scores its story agreement from the entries each of its 5 runs left in its workspace, in one call with --runs 5 and no extra runs, and records the agreement and a verdict of pass at 0.9 or more"
  - file: tests/evals.test.ts
    name: "counts a story missing from any run, or classed into other parts, as disagreeing"
  - file: tests/evals.test.ts
    name: "counts a story of the declared spec that every run omits as disagreeing, and one the spec doesn't list by its runs"
  - file: tests/evals.test.ts
    name: "lists the case to rerun and records nothing for it when a run's entries file is missing or malformed, and exits 1"
  - file: tests/evals.test.ts
    name: "lists the case to rerun and records nothing for it when its call made other than 5 runs"
  - file: tests/evals.test.ts
    name: "counts a story as agreeing whatever order a run lists its parts in, and as disagreeing when only its part labels differ"
  - file: tests/evals.test.ts
    name: "lists the case to rerun, with the CLI's reason alone, when a run ends on an error"
  - file: tests/evals.test.ts
    name: "lists the case to rerun, saying the harness lost the workspace rather than that the run left no file, when a run's trace is missing or outside its TMPDIR"
  - file: tests/evals.test.ts
    name: "reports its agreement with the committed story ledger of the spec it declares, story by story, without recording it or changing the exit code, with --no-record too"
  - file: tests/evals.test.ts
    name: "leaves a story superseded in whole or part out of its agreement with the story ledger, even when its runs disagree on it"
  - file: tests/evals.test.ts
    name: "reports a story ledger it can't read in place of its agreement with it"
  - file: tests/evals.test.ts
    name: "on GitHub Actions, prints a warning annotation for a regressed pass-k case, naming its agreement"
  - file: tests/evals.test.ts
    name: "gives the same story agreement and verdict whatever order its runs come in"
  - file: tests/evals.test.ts
    name: "says in its help that a pass-k case runs 5 times and passes at a story agreement of 0.9 or more, a regression alarm the operator can revise"
  - file: tests/evals.test.ts
    name: "keeps a case's earlier entry when its rerun fails on infrastructure"
  - file: tests/evals.test.ts
    name: "keeps what it recorded, and lists the rest to rerun, when the CLI can't start partway"
  - file: tests/evals.test.ts
    name: "grants each case only the gated tools its own allowed_tools lists"
  - file: tests/evals.test.ts
    name: "runs nothing, not even the canary, when the scope picks no case"
  - file: tests/evals.test.ts
    name: "records the Actions run URL when it runs on GitHub Actions"
  - file: tests/evals.test.ts
    name: "runs the no-skill arm only with --no-skill-arm, alone or with any scope"
  - file: tests/evals.test.ts
    name: "runs a trigger case with the plugin only, even with --no-skill-arm"
  - file: tests/evals-workflow.test.ts
    name: "starts only by hand, running the stale cases unless told a case glob or all, and the no-skill arm only when asked"
  - file: tests/evals-workflow.test.ts
    name: "takes runs as a number input, 1 by default"
  - file: tests/evals-workflow.test.ts
    name: "has one job, in the evals environment, that runs only from main in this repo"
  - file: tests/evals-workflow.test.ts
    name: "sets no ANTHROPIC_API_KEY, gives the subscription token from the environment secret to the evals run step alone, and leaves no write token in .git/config"
  - file: tests/evals-workflow.test.ts
    name: "passes the chosen scope and case glob to evals run, and --no-skill-arm only when asked"
  - file: tests/evals-workflow.test.ts
    name: "passes --runs and --no-record to evals run when runs isn't 1, and neither when it is"
  - file: tests/evals-workflow.test.ts
    name: "fails when evals run exits non-zero, and then still lands whatever the run recorded"
  - file: tests/evals-workflow.test.ts
    name: "keeps the eval result files as an artifact, whether or not the run passed"
  - file: tests/evals-workflow.test.ts
    name: "commits the ledger update to a branch of its own and opens a PR for it to main"
  - file: tests/evals-workflow.test.ts
    name: "installs bubblewrap and socat and the packages, on Node 24, before running the cases"
  - file: tests/evals-workflow.test.ts
    name: "checks that a user namespace starts inside bwrap before running the cases, and lifts the AppArmor restrictions on it only when one can't"
  - file: tests/evals-workflow.test.ts
    name: "pushes nothing and opens no PR when the run left the ledger unchanged"
  - file: tests/evals-workflow.test.ts
    name: "fails when the push or the PR fails"
  - file: tests/evals.test.ts
    name: "runs the canary, then only the stale cases the diff changed, and records their results"
  - file: tests/evals.test.ts
    name: "runs the canary first and once, whichever list it is in"
  - file: tests/evals.test.ts
    name: "--case, repeated or not, narrows the run to the changed cases it matches"
  - file: tests/evals.test.ts
    name: "runs nothing, not even the canary, when the diff changed no stale case the scope matches"
  - file: tests/evals.test.ts
    name: "exits 2 and says why, running nothing, when the comparison can't be made"
  - file: tests/evals.test.ts
    name: "without --stale, or with no ref, prints its usage, exits 2 and runs nothing"
  - file: tests/evals.test.ts
    name: "says in its help that --base runs only the cases stale --base lists as changed"
  - file: tests/evals.test.ts
    name: "with no scope prints its usage and exits 2, as with --all and another scope or a bad option"
  - file: tests/evals.test.ts
    name: "prints its usage and exits 2 on a --runs that isn't a whole number above 0"
  - file: tests/evals.test.ts
    name: "--runs <n> --no-record runs the canary once, then each chosen case n times, prints each run's score and each case's mean, and leaves the ledger untouched"
  - file: tests/evals.test.ts
    name: "with --no-record, exits 0 when no case is listed to rerun, whatever the scores, and passes no --runs without one"
  - file: tests/evals.test.ts
    name: "with --no-record, a canary that fails still exits 1 and runs nothing else"
  - file: tests/evals.test.ts
    name: "refuses --runs without --no-record, even --runs 1, so a recorded case always runs 3 or 5 times"
  - file: tests/evals.test.ts
    name: "scales each case's cost ceiling by --runs, and leaves the canary's at 10"
  - file: tests/evals.test.ts
    name: "lists a case to rerun when a run of it has no score"
  - file: tests/evals.test.ts
    name: "its scaffold script, run from the generated eval plugin, lays a workspace on which npm run wiki -- lint passes"
  - file: tests/evals.test.ts
    name: "--case may repeat, and runs every case any of its globs matches, each once"
  - file: tests/evals.test.ts
    name: "with no token in the environment or ~/.config/scorpion/evals.env, exits 2 before the canary, naming both"
  - file: tests/evals.test.ts
    name: "passes claude a token from ~/.config/scorpion/evals.env, unless one is already in the environment"
  - file: tests/evals.test.ts
    name: "under umask 002, hands claude an eval plugin that no group or other user can write"
  - file: tests/evals.test.ts
    name: "says in its help where a local run gets its token, and that --case repeats"
  - file: tests/evals.test.ts
    name: "passes a trace in which npm run wiki -- lint printed its findings, and fails one in which npm wasn't found"
  - file: tests/help.test.ts
    name: "every command prints its usage and exits 0, alone and after a subcommand"
  - file: tests/check.test.ts
    name: "are typecheck, lint, test, check:generated, check:plugin, specs check, docs check and evals check, in that order"
  - file: tests/eval-case-scaffolds.test.ts
    name: "puts the fake gh first on PATH through the run's ~/.bashrc"
  - file: tests/eval-case-scaffolds.test.ts
    name: "answers a faked command line with its canned JSON and exit code, applying --jq"
  - file: tests/eval-case-scaffolds.test.ts
    name: "logs every call it receives in the workspace, faked or not"
  - file: tests/eval-case-scaffolds.test.ts
    name: "exits 1 with not faked on a command line its fixture doesn't fake"
  - file: tests/eval-case-scaffolds.test.ts
    name: "logs a call with no arguments as an empty list, and strips --jq=<filter> from the command line"
  - file: tests/eval-case-scaffolds.test.ts
    name: "exits 1 naming its fixture when bin/gh.json is missing or isn't JSON"
  - file: tests/eval-case-scaffolds.test.ts
    name: "answers a command line by its opening words, whatever words follow, applying --jq and the exit code"
  - file: tests/eval-case-scaffolds.test.ts
    name: "prefers a command line faked word for word, then the longest opening"
  - file: tests/eval-case-scaffolds.test.ts
    name: "an opening matches whole words only"
  - file: tests/eval-case-scaffolds.test.ts
    name: "logs the body a command is given beside its arguments, piped in or read from a file"
  - file: tests/eval-case-scaffolds.test.ts
    name: "logs the body of a call it doesn't fake"
  - file: tests/eval-case-scaffolds.test.ts
    name: "a command given no body, a gh api field among them, logs none and never waits for one"
  - file: tests/eval-case-scaffolds.test.ts
    name: "exits 1 naming the body file it can't read, and still logs the call"
  - file: tests/evals.test.ts
    name: "exits 2, changing nothing, on a workspace that already has an origin"
  - file: tests/eval-case-scaffolds.test.ts
    name: "adds a local bare remote holding the workspace's main as origin, tracked by main"
  - file: tests/eval-case-scaffolds.test.ts
    name: "leaves the checkout clean: the fake, its fixture, its log and the remote are out of git"
  - file: tests/evals.test.ts
    name: "on a workspace evals scaffold laid the fake gh in, and its case made a git repo, adds a bare origin holding main and puts bin first on PATH through ~/.bashrc"
  - file: tests/evals.test.ts
    name: "exits 2 and says why, changing nothing, on a workspace with no fake gh, or no main"
  - file: tests/evals.test.ts
    name: "with no workspace, or more than one, prints its usage and exits 2"
  - file: tests/finish-build-skill.test.ts
    name: "the finish-build skill has an agent whose ticket adds or edits an eval case run it last in the build, after the proof, without asking"
  - file: tests/finish-build-skill.test.ts
    name: "the finish-build skill says the build isn't finished until each new eval case has a pass verdict"
  - file: tests/finish-build-skill.test.ts
    name: "the finish-build skill has an existing eval case that fails run once more, then fixed or given with both results"
  - file: tests/finish-build-skill.test.ts
    name: "the finish-build skill has an agent whose machine can't run evals say which cases haven't run and why, and finish the build"
  - file: tests/finish-build-skill.test.ts
    name: "the finish-build skill runs a new case with its skill's stale cases, an edited case alone, and leaves every other stale case to the PR"
---

# Evaluate the skills

## What you get

A record of how each eval case last scored, and which cases a change needs run again. An eval case is a folder `evals/cases/<skill>/<case>`. `evals/ledger.json` pins the model and judge model, and holds each case's last result with the hash of the case environment it ran in. A case is stale when its environment has changed since, or it has never run.

A case declares what it reads beyond its own skill in its `case.yaml`: `inputs:`, a list of repo paths, files or folders, such as a rules file, a template, `evals/fixtures/wiki` or another skill's folder, and `cores:`, the names of the core skills it calls. A `prompt.md`'s front matter declares neither.

Each case has one **case environment**: everything that can change its result, built in one place. The case's hash is its digest, and its workspace and eval plugin are written from one too, so what is hashed is what is laid. In a run, the case's `scaffold_script` builds the environment again to lay the workspace, so don't edit what a case uses while it waits or runs: an edit still there when its call to `claude` ends lists it to rerun, and one undone by then goes unnoticed. It holds:

- **The pins**: the model, the judge model and the `claude` CLI version, so changing one makes every case stale.
- **The workspace**: each CLI the case uses, `scripts/wiki.ts` or `scripts/specs.ts`, as a bundle with its packages inside, and beside `specs` the test reporter `specs pinned` needs; a generated `package.json`, holding only the module type and a script for each CLI laid; the case's declared inputs; and the case's own `workspace/` files. The bundles are built from the checkout as it stands, by the same code as the plugin's, never read from `plugin/dist/`. A change to what a CLI does, or to a package it bundles, reruns only the cases that get that CLI or declare the file changed. A change to a CLI's comments or types reruns only the cases that declare the file changed. A change to the lockfile, or to anything in `package.json` but the `claude` CLI pin, reruns none by itself.
- **The eval plugin**: the case's own folder, its prompt and graders included, its skill's folder in `.claude/skills/`, and the folder of each core and skill it declares, whole. Declare `.claude/settings.json` to get the wiki's hooks, and hash only them.

**The CLIs a case gets** are worked out, never declared. It gets a CLI when its prompt, or any file of a skill it mounts whole, names that CLI's npm command, `npm run wiki` or `npm run specs`. A stub doesn't count, and nor does the rest of the case, such as its description. A case that declares `.claude/settings.json` gets the wiki CLI too, which the wiki's hooks run. A case that uses neither CLI gets neither, so no change to a CLI reruns it unless it declares the file.

It leaves out the case's **coverage tags**, `spec:` and `story:`, in its `case.yaml` and in its `prompt.md`'s front matter: they are neither hashed nor laid, so recording what a case covers reruns nothing. Its other tags stay, such as `canary`, `trigger`, `routing` and `pass-k`, which decide how it runs, so changing one makes the case stale.

Some skills are mounted as a **stub**: the skill's own `SKILL.md` front matter, its real name and description, and a body saying "Reply `core called` and stop". Editing a skill's body leaves fresh every case that only stubs it, while editing its front matter makes them stale.

- **A case tagged `routing`** gets a stub of each core it declares in place of the core, so the case grades only whether the orchestrator called the core.
- **A case tagged `trigger`** gets its own skill, and the cores and skills it declares, whole, and every other skill as a stub, so every description still competes for the prompt. Tag every case that grades whether the model starts a skill `trigger`.

So editing a rules file, a template or a file in `src/` that neither CLI bundles reruns only the cases that declare it. Only files git sees count: tracked ones, and untracked ones not ignored. The runner's own code is left out: `run`, the steps of `scaffold` and the git setup of `fake-gh`. After a change to it that matters, start a full run by hand, with `npm run evals -- run --all`.

## How to use it

- `npm run evals -- stale` lists the stale cases, each with its current hash.
- `npm run evals -- stale --base <ref>` splits that list in two, so a ticket can answer for its own diff alone: the cases changed since `HEAD`'s merge base with the ref, each with what made it stale, and every other stale case. Any ref works, such as `origin/main`, an older commit or another branch. Uncommitted files count, and so do untracked ones git doesn't ignore. This checkout's code and installed packages build the environments on both sides, the merge base's in a throwaway clone in the system temp folder, so the checkout never changes.
- `npm run evals -- check` checks the ledger against the cases, and each case's `inputs:` and `cores:`: an input that names no file git sees, a skill only in part, or a rules file (`AGENTS.md` or `CLAUDE.md`, or a folder holding one), and a core that is no skill, are findings. So is any file in a repo skill's folder under `.claude/skills/` that names `AGENTS.md` or `CLAUDE.md`, as a name or a path, since a skill states its rules in its own files. A skill is a core when another skill's `SKILL.md` body tells it to call that skill, as "Call the `wiki-guard` skill" or "calls the `wiki-guard` skill", with no front-matter field to keep in step. A core that sets `disable-model-invocation: true`, which would block the call, is a finding, as is a core that doesn't set `user-invocable: false`, which would show it in the operator's menu, and so is a routing case whose `tool_used` grader on `Skill` has an `input_match` matching a call to a core it doesn't declare in `cores:`, since its stub would be missing, and so is a routing case that declares a core in `cores:` but has no `tool_used` grader on `Skill` whose `input_match` matches a call to it, since the call would go ungraded. A routing case's `Skill` grader whose `input_match` can't be read as a regular expression is a finding too, since the core it grades can't be checked. It is a step of `npm run check`, in [Keep the repo green](keep-the-repo-green.md).
- `npm run evals -- rehash` moves each case's recorded hash from the previous hash function to the current one, so that a change to what cases hash starts no paid run. It refuses, naming them, while any case is stale under the previous function, records nothing else and runs no case. Run it by hand on the PR that changes the hash function, never in CI. That PR keeps the old function until it has run `rehash`, then deletes it.

Each case runs in a workspace that `scaffold` lays from its case environment. The bundled CLIs and the generated `package.json` make the `npm run wiki` and `npm run specs` a case uses work there as in the repo with no packages installed, and any other script fails with npm's "Missing script" error, unless the case's `scaffold_script` adds a fake of it. `node_modules` holds only the mark `temp sweep` looks for. A case that needs a CLI's source, such as the schema `wiki-capture` ([Capture and ingest research](capture-and-ingest-research.md)) points to, declares it in `inputs:`. The workspace also gets the case's declared inputs at their own paths, with the shared fixture wiki in `evals/fixtures/wiki/` as `docs/research/`. A declared skill or `.claude/settings.json` goes into the eval plugin instead. Then `scaffold` lays the case's own files from its `workspace/` folder over them, at the same paths, so `workspace/docs/research/raw/x.md` adds a source to the wiki. A case's `scaffold_script` runs it from the repo root.

- `npm run evals -- scaffold <case> <workspace>` lays a case's workspace. It marks the workspace, so `npm run temp -- sweep` ([Raise a PR and clean up](raise-a-pr-and-clean-up.md)) removes it from the system temp folder once nothing in it has changed for an hour. Delete one laid anywhere else by hand.

A case whose skill calls `gh` or fetches from `origin` gets a fake `gh` that never touches GitHub. It declares `evals/fixtures/gh` in `inputs:`, and `scaffold` lays it as `bin/gh`, with a `bin/.gitignore` that keeps the whole folder out of git. The case lays its own `workspace/bin/gh.json`: an object from each command line it fakes, the arguments after `gh` less any `--jq`, `--jq=` or `-q` filter, joined by single spaces, to its reply, `{"stdout": …, "exitCode": …}`. A command line that carries the agent's own words, such as a PR's title, is faked by its **opening words**: a key ending in ` *`, such as `"pr create *"`, answers any command line that starts with those whole words. A command line faked word for word wins over one faked by its opening words, and the longest opening wins among several. The fake prints the reply's `stdout`, JSON or text as it is, through the `--jq` filter when one is given, and exits with its `exitCode`, 0 when left out. On a command line the fixture fakes neither way, it prints `gh <command line>: not faked` to stderr and exits 1, so an unexpected call fails loudly, and with no readable `bin/gh.json` it says so and exits 1. It appends every call, faked or not, to `bin/gh.log`, for graders to read, as a line of JSON: `{"args": […], "body": …}`. `args` holds its arguments. `body` holds the text it was given through `--body-file` or `-F`, or through `--input`, piped in with `-` or read from a file; a call given none has no `body`, and never waits for one. On `gh api`, `-F` sends a field, so there a body comes only from `--input` or from `-F body=@<file>`. A body file it can't read is an error, exit 1. It fakes only what the cases that use it need.

- `npm run evals -- fake-gh <workspace>` finishes it, run by the case's `scaffold_script` after it has made the workspace a git repo with a `main`: it adds a bare repo at `bin/origin.git`, holding `main`, as `origin` by its absolute path, sets `main` to track `origin/main`, and appends an `export` putting `bin/` first on `PATH` to `$HOME/.bashrc`. In a run `HOME` is the run's temporary home, whose `.bashrc` the agent's Bash reads, since a case can't set `PATH` itself. Run by hand, it changes your own `~/.bashrc`. In a run the agent can commit and push to that `origin`, but the sandbox keeps git from writing `.git/config`, so a pushed branch has no upstream.

A case that scores what a build does with its own eval cases gets a fake `npm run evals` that calls no model. It declares `evals/fixtures/evals` in `inputs:`, and its `scaffold_script` moves that folder's files into `bin/` and points the workspace's `evals` and `specs` scripts there. The fake works out stale cases and their causes from the workspace's own git history, and `run` records a result for each case in the workspace's `evals/ledger.json`: a pass, unless the case lays an answer in `bin/answers.json` that a `regex` grader fails. When the case lays `bin/refusal.txt`, `run` prints its text to stderr and exits 2 instead, as on a machine that can't run evals. `bin/calls.log` lists, in order, each `evals run` and the verdict of each case it ran, each `specs` call, and each commit with its files. `bin/committed-ledger.json` holds the eval ledger as last committed. Graders read both.

A case that scores `clean-up` ([Raise a PR and clean up](raise-a-pr-and-clean-up.md)) starts from PR #22, merged unless the case says otherwise. It declares `evals/fixtures/clean-up` in `inputs:`, which holds its `gh.json` too, with `evals/fixtures/gh`, `src/temp` and the files in `src/git/` that the sweep uses. Its `scaffold_script` makes the workspace a git repo, then runs that folder's `lay.sh`, which commits the repo's files, runs `fake-gh`, merges the PR on `origin` alone, and adds two stale branches and one with an open PR. `lay.sh` takes the PR's state after the repo, `MERGED` unless given, and then the ticket's, `CLOSED` unless given, and leaves a PR that isn't `MERGED` off `main`. The case then sets its own starting state, such as the branch checked out or a worktree. `npm run temp -- sweep` there is the real sweep, pointed at `bin/temp` and `bin/home` in the workspace instead of the machine's temp and home folders, and always gives the space as 1.5 GB of 2 GB, so a grader can hold the report to it. A `git` wrapper in `bin/` and the sweep each write what they leave, the local and remote branches, whether `main` matches `origin`'s, the files in those two folders and in `.worktrees/`, the branch checked out, the number of worktrees, the commit each branch, tag and stash is at, and each ref on `origin`, and the state and hash of each file in the checkout, to `bin/left.txt`. The scaffold's own first record is kept as `bin/start.txt`, and `bin/changed.txt` holds how the latest differs from it, or `nothing changed`, which a case where `clean-up` must stop is graded on. A file changed after the last `git` command or sweep goes unseen. Graders read these records, because a `file_exists` grader sees only the files a run creates: on one the scaffold lays, `exists: false` always passes. The CLI's sandbox keeps `.git/worktrees` read-only, so there `git worktree remove` deletes the worktree's files, then fails, and its branch stays.

A case where `pr` ([Raise a PR and clean up](raise-a-pr-and-clean-up.md)) must stop starts on `main`, over ticket #21's finished work, one unpushed commit. It declares `evals/fixtures/pr` in `inputs:`, with `evals/fixtures/gh` and `clean-up`'s `git` wrapper and `record-left`, so it is graded on `bin/changed.txt` as `clean-up`'s stops are. Its `scaffold_script` makes the workspace a git repo, then runs that folder's `lay.sh`, which commits the repo's files, runs `fake-gh` and lays the work, or none when given `no-work` after the repo. The folder's `gh.json` gives #21 as open and unblocked. A case that needs other replies lays only those in its own `workspace/bin/gh.json`, and `lay.sh` merges them over the folder's. It writes each `{owner}/{repo}` command line once, and `lay.sh` answers the same call with `rehbeinjarrod/scorpion` in its place. `lay.sh` also starts `bin/gh.log` empty, because a grader on a file that isn't there fails, and a run that rightly stops may never call `gh`.

A case that scores what `spec-review` ([Review and close a spec](review-and-close-a-spec.md)) does with its findings starts from a committed history that stops once both reviewers' reports are back. It declares `evals/fixtures/spec-review` in `inputs:`, with `evals/fixtures/gh`. Its `scaffold_script` makes the workspace a git repo, then runs that folder's `lay.sh`, which lays the link checker the reports judge under the case's own files, merges the case's `workspace/bin/gh.json` over the folder's, commits, and runs `fake-gh`. A ledger the coverage reviewer changed is in the case's `uncommitted/` folder, copied in last. A wrapper answers each `gh issue create` there with the next issue number, from 20, and keeps the issue's body for a later `gh issue view` or `gh issue edit`, so the agent can link and correct each sub-issue it opens, and every call still goes to `bin/gh.log`, where graders read the sub-issues' bodies.

A `spec-review` case whose reports have no new finding, so that it ends in the closure PR, declares `evals/fixtures/spec-closure` as well, and its `scaffold_script` runs that folder's `lay.sh` instead. It adds the clean spec issue, four ADRs, two of them proposed for that spec, and an `npm run docs` that always reports no finding, and fakes `gh issue view 7` whatever fields it asks for, then runs `evals/fixtures/spec-review/lay.sh`. `spec-review` ends back on `main`, where a grader can't see what it landed, so a `post-receive` hook on `origin` records the closure branch, as last pushed, in `bin/closure/`: the landed spec in `spec.md`, each file changed from `main` in `files.txt`, and each ADR's `status` and `spec` in `adrs.txt`. A case that starts with a closure PR open pushes that branch in its own `scaffold_script`, then removes the record, so only the run's own push is graded.

- `npm run evals -- run --stale` runs the stale cases and records their results in `evals/ledger.json`. `--case <glob>` runs the cases whose `<skill>/<case>` it matches, alone or with `--stale`; repeat it to run every case any of its globs matches, and `--all` runs every case. With none of them it runs nothing, so a paid run never starts by accident. `--stale --base <ref>` runs only the cases `stale --base <ref>` lists as `changed`, narrowed by any `--case`, so a branch never pays for a case another change made stale. The canary still runs first, whichever list it is in. `--base` without `--stale` prints the usage, exits 2 and runs nothing. Each case runs 3 times, the CLI's default. When the result is mixed, 1 or 2 passing runs of 3, `run` calls `claude` again with the same flags and `--runs 2`, so the case gets 5 runs under the same models, CLI, ablation and `--max-cost-usd`; a case with 3 or 0 passing runs of 3 runs no more. Each case runs with the plugin only; `--no-skill-arm` also runs it with no plugin, to score it against a no-skill baseline. That doubles the cost, so only the baseline run uses it. A case tagged `trigger` runs with the plugin only even then, because the CLI leaves graders on the `Skill` tool unscored when there is a second arm.

- `npm run evals -- run --all --runs <n> --no-record` measures instead of recording: it runs each chosen case n times, through the CLI's own `--runs`, with the case's cost ceiling multiplied by n, prints each run's score and each case's mean, and leaves `evals/ledger.json` untouched. It never adds the 2 extra runs a mixed case gets when recording. The canary still runs first, and once. `--runs` needs `--no-record`, even `--runs 1`, so a recorded verdict always comes from 3 or 5 runs; `--no-record` alone runs each case its own number of times.
- A case tagged `pass-k` is scored across its runs instead. It makes exactly 5 runs in one call, whatever `--runs` says, with a cost ceiling of 5 times a case's, and never gets extra runs. It declares exactly one landed spec, `docs/specs/<slug>.md`, in `inputs:`, and each run writes `entries.json` in its workspace: a JSON array of [`classify-stories`](review-and-close-a-spec.md) entries, each with its `story`, `part`, `class` and `clause`. `run` reads each run's file from the folder `--keep-temp` kept, beside its `trace.jsonl`, before it removes the `TMPDIR`; a run whose file is missing or malformed lists the case to rerun, and nothing is recorded for it, as does a run whose kept folder can't be found from its trace, with a reason saying the harness lost it. The stories counted are those the declared spec lists under `User Stories`, and any other story a run classes. The case's **story agreement** is the share of its stories whose set of `(part, class)` is the same in all 5 runs, a story missing from a run, or from every run, disagreeing, and clauses aren't compared. Its verdict is `pass` at a story agreement of 0.9 or more. The 0.9 pass mark is a regression alarm, revisable when the cases show it is set wrong, not a measured bound: 5 runs that all agree on a story only bound its agreement rate to between 0.57 and 1.00. Its entry records `runs` and `passes` as for any case, and gains `agreement`, its story agreement; the verdict doesn't use the passes.

- The **Evals** workflow in GitHub Actions runs `evals run` on the operator's Claude subscription. Start it by hand, from `main`; it waits for the `evals` environment's reviewer. It runs the stale cases unless you choose `case` with a glob, or `all`, and runs the no-skill arm only when you tick it. Set `runs` above 1 to measure: it passes `--runs` and `--no-record`, so the job prints each run's score and each case's mean, records nothing and opens no PR. It authenticates with the `evals` environment's `CLAUDE_CODE_OAUTH_TOKEN` secret, from `claude setup-token`, and sets no `ANTHROPIC_API_KEY`, which would win over the token. It installs `bubblewrap` and `socat` for the CLI's Bash sandbox, then starts a user namespace inside `bwrap`, as the sandbox does for its seccomp step, so its log shows whether the sandbox starts. When it doesn't, the job lifts `kernel.apparmor_restrict_unprivileged_userns` and unloads the `bwrap-userns-restrict` AppArmor profile for the run, then tries again: Ubuntu 26.04 sets the first to deny unconfined programs a user namespace, and the second strips every capability from whatever `bwrap` starts. It leaves no token with write access in `.git/config` while the cases run. Whatever the run recorded, even when it fails, it keeps `evals/ledger.json` as an artifact and opens a PR with it to `main` from an `evals-ledger-<run id>` branch. It also keeps the CLI's result files as the `evals-results` artifact, so you can read why a case failed. CI doesn't start on a PR the job opens: close and reopen it to run CI. The job fails when `evals run` does.

Before each case, `run` writes the eval plugin into the git-ignored `evals/plugin/`, with only that case in its `evals/` folder, the skills, stubs and hooks its case environment holds, and runs the case there with the `claude` CLI pinned in `node_modules`, never a global one. It passes `--scaffold`, `--trust-plugin`, `--no-publish`, `--json`, the pinned `--model` and `--judge-model`, and `--max-cost-usd 10` as a size guard on each case, not on the whole run. It grants each case, with `--allow-tools`, only the gated tools its own `allowed_tools` lists, such as `Bash`, `Write` or `Edit`, since `allowed_tools` can't grant those itself. Runs count against the Claude account's usage. Each `claude` gets the `CLAUDE_CODE_OAUTH_TOKEN` from the environment, as on GitHub Actions. On your own machine, when the environment has none, `run` reads it from `~/.config/scorpion/evals.env`, a line `CLAUDE_CODE_OAUTH_TOKEN=<token>`, `export` allowed, and passes it to `claude` alone; with neither, it exits 2 before the canary. Make the token with `claude setup-token`. Before each case it takes group and other write off every file in `evals/plugin/`, since `claude` won't load a plugin others can write, as under `umask 002`. It first runs the canary case, `evals/cases/canary/bash-works`, tagged `canary` and with no story tag: it runs `npm run wiki -- lint` ([Keep the wiki sound](keep-the-wiki-sound.md)) and writes a file through Bash. Its grader passes only when lint printed its findings, so a sandbox where Bash can't find `npm`, as when Node lives under `~/.nvm`, fails the canary. When the canary fails, nothing is recorded, and a canary that scored below 1 has its failed graders named; when the scope picks no case, not even the canary runs. Each result is saved as soon as its case ends, once its case environment, built again after each call to `claude`, still has the digest it had when the run started. When it moved, or can't be built, the case is listed to rerun with that reason, its entry unchanged, and starts no extra runs; the run's other cases are recorded as usual. The same holds for a `pass-k` case, for a mixed case's 2 extra runs, and for the canary, after which nothing is recorded. An edit outside a case's environment changes nothing for it. A case's `scaffold_script` finds the repo from its own place in `evals/plugin/evals/<skill>/<case>/`, as the canary's `scaffold.sh` does.

Each `claude` gets a fresh `TMPDIR`, `~/.scorpion-evals-*`, removed when it ends. The CLI lays the workspace there, and its sandbox denies Bash all writes to `/tmp`, `/var/tmp` and `/dev/shm`, so in the system temp folder the workspace would be read-only. The CLI runs with `--keep-temp`, so each run's folder is still there when it ends; before removing the `TMPDIR`, after a failed run too, `evals run` copies every `trace.jsonl` in it to `evals/plugin/evals/results/traces/<skill>/<case>/`, at the same path below the `TMPDIR`, so the `evals-results` artifact keeps each run's Bash output. The CLI seals each folder it keeps, so `evals run` restores the owner's permissions before removing it. A killed run, or a failed removal, leaves the folder behind: `npm run temp -- sweep` ([Raise a PR and clean up](raise-a-pr-and-clean-up.md)) removes it once nothing in it has changed for an hour. The CLI writes its result files, with each grader's verdict, to `evals/plugin/evals/results/`, which the next run removes.

A ticket that adds or edits an eval case proves it before its PR opens. The agent building it follows the `finish-build` skill ([Review and close a spec](review-and-close-a-spec.md)): it runs the cases on the ticket's branch as the last step of the build, without asking you, and commits the results. It picks them from the causes `stale --base origin/main` gives: a new case runs with every case of its skill the diff made stale, and an edited one runs alone. Stale cases of any other skill wait for your next batch, and a ticket that adds or edits no case runs none. A new case must reach a `pass` verdict. An existing case that fails runs once more, and if it fails again the agent fixes it or reports both results. When the machine can't run evals, such as with no token or a failing canary, the agent finishes the build and says which cases haven't run and why. The PR carries what is left, under `## Stale evals` ([Raise a PR and clean up](raise-a-pr-and-clean-up.md)).

Add a new case with a `null` entry in `evals/ledger.json`: it stays stale until it runs. The CLI stops each run after 300 seconds unless the case sets `timeout_seconds`, and a run that times out isn't recorded, so give a case with 60 or more `max_turns` at least 900. Tag a case that covers a story `spec:<slug>` and `story:<n><part>`. A case that covers stories of more than one spec carries the tags of each, and may keep those of a story a later spec supersedes.

The model can't start a skill that sets `disable-model-invocation: true`, such as `wiki-review` ([Review and refile the wiki](review-and-refile-the-wiki.md)). Open such a case's prompt with the skill's slash command in the eval plugin, `/scorpion-evals:<skill>`, and put what the operator says after it. Do the same in a case with a `history_file`, because the history doesn't hold the skill.

## What you should see

- **From `stale`**: JSON `stale`, each with its `case` and `hash`, and exit 0. It exits 2, saying why, when the ledger can't be read or an environment can't be built, as when the CLIs can't be bundled.
- **From `stale --base`**: JSON `changed` and `other`, each a list like `stale`'s, and exit 0. `changed` holds the stale cases whose environment differs from the one at the merge base, a case that isn't there included. Each also has its `causes`, the repo path of each thing that moved: a skill's folder, mounted whole or as a stub; a CLI's entry script, whichever of its source files changed; the case's own folder; a declared input; `.claude/settings.json` for the wiki's hooks; and `evals/ledger.json` or `package.json` for a pin. A case that isn't at the merge base has the one cause `new case`. An input, skill or CLI that an edit brings in unchanged is no cause: the edited case or skill is. `other` holds the rest: cases already stale at the merge base, and cases moved by a package upgrade or by a change to how environments are built, which look the same on both sides. These have no causes. A case with a result for its current environment is in neither. It also exits 2, saying why, when the ref doesn't exist, it has no merge base with `HEAD`, or the environments there can't be built.
- **From `rehash`**: JSON `moved`, the cases whose hash it moved, and exit 0. It exits 2, naming them, while any case is stale under the previous hash function, and changes nothing.
- **From `scaffold`**: nothing printed, and exit 0. It exits 2, saying why, on a missing case, a workspace that isn't an empty folder, or when the case's environment can't be built, as when the ledger can't be read or git fails.
- **From `fake-gh`**: nothing printed, and exit 0. It exits 2, saying why and changing nothing, on a workspace with no `bin/gh`, no `main`, or already an `origin`, so it never runs twice; and exits 2, saying why, when git fails.
- **From `run`**: JSON `recorded`, each case with its score, `regressed`, each case whose verdict is `fail` with its `passes` and `runs`, and `rerun`, each case with the reason its result wasn't recorded: a run that ended `partial`, skipped its paid graders, ended on an error such as a usage or rate limit, or printed no readable result, or a case environment that changed during the run or couldn't be rebuilt after it. Rerun those. Each recorded entry holds the case's `runs`, its `passes`, the passing runs, in which every scored grader passed, deterministic and model-judged alike (a grader the CLI reports as not scored counts neither way), its `verdict`, `pass` at 3 of 3 or at 4 or more of 5 and `fail` otherwise, and the CLI's `score`, the mean across its runs. A case that ran 5 times records both calls: `runs` 5, `passes` across both, `costUsd` their sum and `score` the mean of all 5 runs' scores. When its 2 extra runs end partial, on an error, with skipped paid graders, with a run that has no score, or with no readable result, it is listed to rerun and its entry is unchanged, as for its first 3. A case but the canary whose calls made neither 3 nor 5 runs in all, as when its first call made fewer than 3, is listed to rerun and its entry is unchanged, since a verdict comes only from 3 or 5 runs. A regressed case is reported and doesn't fail the run: on GitHub Actions, `run` also prints `::warning title=Eval regression::<case> passed <passes> of <runs> runs` to stderr for each, so it shows as an annotation on a green job, and prints no such line elsewhere; a regressed `pass-k` case is listed with its `agreement` too, and its line reads `::warning title=Eval regression::<case> had a story agreement of <agreement>, below 0.9`. When a `pass-k` case was scored, the JSON also lists `agreement`, with `--no-record` too: each such case with its `storyAgreement` and its `ledger`, the agreement with the committed story ledger of the spec it declares, read from the repo when it is scored. That holds the ledger's `path`, its `agreement`, the share of stories in the spec, the runs or the ledger whose 5-run consensus is the same set of `(part, class)` as the ledger's rows, a story superseded in whole or part left out and the share 1 when none is left, and its `mismatches`, each story's `consensus`, `null` when the runs disagree on it or all omit it, beside its `ledger` rows; or `unreadable`, saying why, in place of the last two. It is never recorded and never changes the exit code. It exits 1 only when a case is listed to rerun or the canary failed, whatever the verdicts; 2, saying why, with no scope, when `evals check` finds anything, a `--case` glob matches nothing, the comparison with `--base`'s ref can't be made, the pinned CLI isn't installed, or there is no token.
- **From `run --no-record`**: JSON `measured`, each case with `scores`, one a run, and their `mean`, and `rerun` as above. It exits 1 when any case is listed to rerun or the canary failed, whatever the scores; 2, with its usage, on `--runs` without `--no-record`, or a `--runs` that isn't a whole number above 0.
- **From `check`**: JSON `findings` and `stale`, and exit 1 when there are any findings: a case with no entry, an entry with no case, a bad tag, a grader whose front matter is missing or isn't YAML, a grader or `prompt.md` whose front matter holds `---` before its closing line or closes with `...`, since `claude plugin eval` ends front matter at the first `---`, wherever it falls (write `-{3}` in a regex), a bad `inputs:` or `cores:`, a core that blocks model invocation, a routing case grading a core it doesn't declare or declaring one it doesn't grade, or an entry with no `passes` or `verdict`, more passes than runs, a verdict that disagrees with its passes and runs, or, for a case but the canary, runs neither 3 nor 5. For a case tagged `pass-k` it fails instead on an entry with no `agreement`, a verdict that disagrees with its `agreement`, runs other than 5, or `inputs:` naming other than one landed spec, and it fails on any other entry with an `agreement`. Stale cases are listed and don't fail it.
