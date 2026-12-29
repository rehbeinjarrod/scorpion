# scorpion

A requirements management product, built by agents from researched requirements and recorded decisions. One glossary covers the product and the repo that builds it, so each term means one thing everywhere.

## Language

### People

**Operator**:
The human the repo belongs to, and the one who approves. In the research wiki, only the operator watches an ingest, accepts or rejects drafts, settles disputes, approves moves, agrees to file an answer or fix a lint finding, and promotes. In the build, only the operator accepts a spec's closure, and with it the spec's ADRs. An agent asked to do any of these says it isn't the operator and leaves the item open.
_Avoid_: the user, the human, owner

### Building the product

**Requirement**:
Something the product needs or demands, stated as an end state with its acceptance criteria, and prioritised and classified so that specs can slice it. It covers the repo's own build tooling as well as what the product ships, and most of its non-functional requirements. A requirement can cut across specs, and no spec has to deliver all of it. Requirements describe the future, so together they can ask for more than any agent has been given authority to build. A requirement never tracks the specs that slice it, just as research never tracks build objectives.
_Avoid_: story, ticket

**Business rule**:
A policy the business holds, recorded with its source, that requirements point up to. A rule constrains requirements and never names one.
_Avoid_: policy, principle, constraint (a constraint is a requirement that a business rule or ADR imposes)

**Spec**:
The handover that gives agents authority to build one slice of the requirements: its problem, solution, user stories, and implementation and testing decisions. A spec that covers less than a requirement, or words it differently, is a slice, not a miss or a duplicate. It is worked in its issue and lands in the repo once built.
_Avoid_: PRD, plan, requirement

**Ticket**:
An issue sized for one agent session to build, usually a sub-issue of a spec. Its PR closes it.

**Spec review**:
A check of the whole spec against the code as it stands on `main`. It asks two things: whether the code does what each story and decision asks (conformance), and whether a test pins each story so the behaviour can't just work by accident (coverage). A review ends in exactly one of two ways: findings, which become new work on the spec, or a clean result, which opens the closure.
_Avoid_: verification, QA, code review

**Run budget**:
The bar spec review holds a spec to before any reviewer starts: once the spec's sub-issues name three or more findings runs, the distinct commits in their "Found by spec review (…) at <commit>" lines, waived ones included, spec review lists the open sub-issues and asks the operator whether to review again or stop to fix or waive them. It reviews only on their yes.
_Avoid_: retry limit, max runs

**Closure**:
The one change that ends a spec, opened by a clean spec review: the spec lands in the repo, its ADRs are accepted, each story it supersedes in an earlier landed spec is marked with its successor, and its issue closes. The operator's merge is the acceptance.
_Avoid_: sign-off, done

**Story ledger**:
A spec's record of how each of its stories is pinned, one row per story, or per part of a split story. A one-off event in a story is recorded as done, with its evidence.
_Avoid_: traceability matrix, coverage report

**Pinned**:
A story is pinned when a named deterministic test fails if what the story names is deleted.
_Avoid_: tested, covered (an eval case covers; only a test pins)

**Pin**:
The tests and mutations a story ledger's row names, which together hold its story. A row that names no tests has no pin.
_Avoid_: evidence (a `done` row's evidence is the PR, issue or commit that shows it happened)

**Touched row**:
A row of a landed spec's story ledger that a diff edits, or whose pin, the code its tests share, or what surrounds its mutations it changes, so it is proven again, and judged again where the proof can't settle it. A touched ledger is one with a touched row.
_Avoid_: stale row, affected row

**Eval-only story**:
A story, or part of one, that only an agent's judgement satisfies, so only an eval case can cover it. A story with an eval case is "covered by an eval", never "pinned".
_Avoid_: untestable story

**Waiver**:
The operator's acceptance of a gap, given by closing the sub-issue that raised it as not planned, with a reason. On an eval-only story that no eval case covers, the story ledger's row records it, with the reason and a link to that sub-issue.
_Avoid_: exemption, exception, skip

**Eval case**:
A scripted run of an agent on a skill, graded on what the agent does, that covers one or more eval-only stories.
_Avoid_: eval test, test case

**Case environment**:
Everything that can change an eval case's result: its workspace, the skills and hooks it mounts, its prompt and graders, and the pinned models and CLI version.
_Avoid_: inputs (a case's declared inputs are only part of its environment), tool closure

**Coverage tag**:
A `spec:` or `story:` tag on an eval case, recording which spec and story the case covers. It is no part of the case environment, so changing one makes no case stale.
_Avoid_: story tag (for both kinds), tag (alone; other tags decide how a case runs)

**Stale case**:
An eval case whose environment differs from the one its last recorded result came from, so that result no longer counts until it runs again.
_Avoid_: outdated case, failing case

**Cause**:
A repo path whose change since the merge base made an eval case stale, such as a skill's folder or a CLI's entry script, or `new case` when the case isn't at the merge base. Something unchanged that an edit brings into the case environment is no cause.
_Avoid_: reason (why a case is listed to rerun)

**Canary case**:
The eval case run first in every eval run, to show the run's environment works. When it fails, nothing from the run is recorded.
_Avoid_: smoke test, health check

**Passing run**:
One run of an eval case in which every scored grader passed, deterministic and model-judged alike.
_Avoid_: clean run, green run

**Verdict**:
An eval case's pass or fail, from how many of its runs were passing runs: it passes at 3 of 3, or at 4 or more of 5. A case tagged `pass-k` passes instead when its story agreement is at least 0.9. A case's score is a measurement and decides nothing.
_Avoid_: passed (of a score), threshold

**Story agreement**:
Of the stories a `pass-k` eval case's spec lists or any of its runs classes, the share that all its runs class the same way, as the same parts with the same classes. A story missing from a run, or from every run, disagrees.
_Avoid_: consistency, accuracy (story agreement compares the runs with each other, not with the story ledger)

**Regressed case**:
An eval case whose last verdict is fail. An eval run reports it, and does not fail because of it.
_Avoid_: failing case, broken case

**Core skill**:
A model-invoked skill that owns rules more than one skill applies, or that a rules file sends an agent to, and is called for those rules.
_Avoid_: leaf skill, sub-skill, shared skill

**Orchestrator skill**:
A skill, usually started by the operator, whose steps call core skills and hold only the rules no other skill applies.
_Avoid_: hub skill, parent skill

**Routing case**:
An eval case graded only on whether an orchestrator skill calls the core skill it should.
_Avoid_: trigger case (a trigger case is about a description drawing a skill unprompted)

**Binding check**:
A check whose failure stops work from moving on: an agent's turn ending, a push, or a merge. A check that only reports is advisory, not binding.
_Avoid_: gate, guard, required check (a required check is one way to bind, at merge)

**Enforcer**:
The one check that holds a rule, so nobody has to remember it. A rule with no enforcer is a judgement call.
_Avoid_: guard, validator

**Survivor**:
A deliberate change to the code that no test notices. It may show a gap in the tests, or a change no test could or should catch, so a survivor is a question, not a defect.
_Avoid_: surviving bug, test failure

**Feature**:
Something a user can get done, made up of one or more commands, hooks and skills. A command is a way into a feature, not a feature itself.
_Avoid_: command, capability, story

**Entry point**:
A way into a feature: an npm script other than `prepare`, or each of its subcommands when it has them; a Claude Code hook in the repo's settings or the plugin; a git hook; or a skill. Each belongs to one feature, its main one, however many use it.
_Avoid_: entry function, which is the code a command runs

**Committed doc**:
A Markdown file git tracks, outside the local-only research wiki. Every clone has the same committed docs, so they may link only to each other and to external URLs.
_Avoid_: repo doc, tracked doc

**Repo skill**:
A skill that builds or maintains this repo, used by the operator and agents and never shipped to the product's users. The research wiki's and spec review's skills are repo skills. A skill the product ships is just a skill.
_Avoid_: dev skill, internal skill, project skill

### Research wiki

The **Research wiki** is the local-only knowledge base that research feeds and the build draws on. An agent maintains it, and it is filed by actionability (PARA).

#### Who works the wiki

**Researcher**:
Whoever directs the wiki in a session: the operator, or an agent acting for them. An agent can be a researcher, but never the operator.
_Avoid_: using "researcher" to mean only the human

#### What the wiki holds

**Source**:
An unchanging file in `raw/`, kept exactly as it arrived. Every page traces back to one or more sources.
_Avoid_: note, raw note, document

**Report**:
A source written by a research agent.
_Avoid_: research note

**Clipping**:
A source captured from the web.
_Avoid_: clip note

**Page**:
A wiki note the agent maintains, built from one or more sources. In Obsidian, any note in the wiki outside `raw/` is a page.
_Avoid_: article, entry

**Finding**:
A single claim on a page, backed by its primary source.
_Avoid_: fact, insight

**Draft**:
A page written or changed by an unwatched ingest, not yet accepted by the operator.
_Avoid_: unreviewed, pending

**Watched ingest**:
An ingest the operator asked to watch, so they discuss the takeaways before anything is written and its pages need no acceptance. Every other ingest is unwatched, however it was started and by whom.
_Avoid_: human-started ingest, interactive ingest

#### Filing (PARA)

**Project**:
Research serving one named build objective, filed while that objective is live. Means the PARA category only, never the product.
_Avoid_: using "project" for scorpion itself (say "the product" or "the repo")

**Objective**:
The build outcome a project serves, named by one fixed link: a spec's issue, a requirement, an ADR or a landed spec. It names the outcome and never tracks progress towards it; the issue tracker does that.
_Avoid_: goal, purpose, status

**Area**:
A standing domain of research with no end date.
_Avoid_: topic, domain

**Resource**:
Reference research on a topic, not tied to an objective.
_Avoid_: reference, library

**Archive**:
Where inactive projects, areas and resources go whole. Nothing is deleted, and pages can come back out.
_Avoid_: using "archive" for a saved query answer

#### Operations

**Capture**:
Registering a source: its frontmatter, its place in the ingest queue, and its log entry. A source sitting in `raw/` without a capture is a job for capture.
_Avoid_: import, save

**Ingest**:
Compiling one captured source into pages: filing it, writing or updating pages, and cascading to related pages.
_Avoid_: process, digest

**Promote**:
Restating a finding as a committed requirement or ADR that stands alone without the wiki.
_Avoid_: publish, export
