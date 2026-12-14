---
type: spec
status: built
date: 2026-12-04
issue: "https://github.com/rehbeinjarrod/scorpion/issues/1"
requirements:
  - ../requirements/0001-every-source-enters-research-through-a-recorded-capture.md
  - ../requirements/0002-research-is-compiled-into-linked-pages-that-never-silently-lose-a-finding.md
  - ../requirements/0003-unwatched-agent-writing-stays-provisional-until-the-operator-accepts-it.md
  - ../requirements/0004-questions-are-answered-from-compiled-research-with-citations.md
  - ../requirements/0005-research-stays-filed-by-how-actionable-it-is.md
  - ../requirements/0006-the-wiki-s-health-is-checked-mechanically-and-by-judgement.md
  - ../requirements/0007-a-finding-can-become-a-standalone-requirement-or-decision.md
  - ../requirements/0024-tooling-degrades-gracefully-where-inputs-are-missing.md
  - ../requirements/0029-each-record-shape-is-defined-once-and-validated-everywhere.md
  - ../requirements/0030-each-domain-term-has-one-meaning-everywhere.md
  - ../requirements/0031-commands-are-machine-readable.md
  - ../requirements/0032-the-product-ships-as-a-plugin-that-installs-and-updates-cleanly.md
  - ../requirements/0033-hooks-follow-the-hook-protocol-and-are-never-the-sole-enforcer.md
  - ../requirements/0034-docs-and-the-wiki-read-the-same-in-obsidian-on-github-and-to-agents.md
  - ../requirements/0036-research-content-stays-local-and-committed-docs-stand-alone.md
  - ../requirements/0037-code-runs-directly-on-supported-node.md
tags: [spec, research-wiki, wiki-tooling, typescript]
---

# Research wiki: capture, ingest, lint and PARA review for a local LLM wiki, with TypeScript tooling

## Problem Statement

I design scorpion, a requirements management product, by researching first and then building from what I learn. Research arrives as reports from research agents, web clippings and pasted material, but today each one is just a file sitting in a folder. Nothing compiles those sources into pages I can browse in Obsidian. Nothing keeps findings consistent as new sources contradict old ones, files research by how actionable it is, or carries a finding into a requirement or ADR. The research I've already done goes stale and gets lost, the build can't draw on it reliably, and agents working in the repo can't trust or extend it.

## Solution

A local-only **Research wiki**, run by agents, following Karpathy's LLM Wiki pattern (unchanging sources → wiki pages the agent maintains → a committed rules file) and filed by PARA (Projects, Areas, Resources, Archives).

- Every source enters through **capture**, which gives it front matter and a place in the ingest queue.
- **Ingest** compiles one source at a time into **pages**:
  - It files each page by PARA order.
  - It updates related pages with links in both directions.
  - It marks contradicted findings instead of overwriting them.
  - It updates the index and the log.
- Research triggers ingest automatically as a follow-up. Pages written by an ingest nobody watched are **drafts** until I accept them.
- **Lint** health-checks the wiki in two passes: first a script with deterministic results (front matter, links, anchors, orphans, uncaptured sources, grounding), then LLM judgement checks (contradictions, stale claims, gaps).
- A weekly **review** handles drafts, disputed pages and PARA moves.
- **Promote** turns a finding into a committed requirement or ADR that stands alone.
- The wiki's content stays on my machine, while its machinery (rules, glossary, skills, scripts, schemas, templates) is committed.
- The tooling is TypeScript, built so the same code carries over to the product, which will ship as a Claude Code plugin.

## User Stories

### Capture

1. As the researcher, I want every source to enter the wiki through capture, so that every source has the same front matter and a place in the ingest queue.
2. As the researcher, I want a research agent's report captured as a **Report**, so that agent output is a first-class source.
3. As the researcher, I want a web page saved with Obsidian Web Clipper to land in the sources folder as a **Clipping** with dated, kebab-case naming, so that clips never end up in the committed docs.
4. As the researcher, I want pasted text or a URL captured on request, and a URL whose full text can't be fetched left as a gap for the operator to clip, so that I can feed the wiki without leaving the conversation and nothing stalls.
5. As the researcher, I want a source that's in the sources folder but was never captured to be reported as a job for capture, so that clips made outside Claude are never silently skipped.
6. As the researcher, I want capture to append a `source` entry to the log, so that the log records when each source arrived.
7. As the researcher, I want an existing source to be impossible to edit, while new sources can still be created, so that sources stay as they arrived.

### Ingest

8. As the researcher, I want to start ingest myself on a named source, or with no argument to see the queue, so that I control what gets compiled when I'm present.
9. As the operator, I want ingest to discuss the takeaways with me before writing when I ask to watch it, so that I shape how the source is read.
10. As the researcher, I want research to trigger ingest as a follow-up without me, so that the wiki keeps up with research automatically.
11. As the operator, I want every page an unwatched ingest writes or changes to be marked as a draft, an ingest being unwatched unless I asked to watch it, however it was started, so that nothing it wrote reads as settled until I accept it.
12. As the researcher, I want ingest to sort each source as new, an update, disputed, or no new material, so that its effect on the wiki is explicit.
13. As the researcher, I want ingest to file pages in PARA order (project, then area, then resource), so that pages sit where their actionability puts them.
14. As the researcher, I want a page filed as a project to name the build goal it serves, so that every project is tied to a live goal.
15. As the researcher, I want ingest to update every related page with links in both directions, so that knowledge compounds instead of fragmenting.
16. As the researcher, I want every finding on a page to keep its primary-source link and list the sources it was compiled from, so that every finding is traceable.
17. As the researcher, I want a contradicted finding marked as disputed, with a dated line naming the newer source, so that nothing is silently overwritten.
18. As the researcher, I want a finding that a newer source plainly replaces marked "Superseded by …", so that I can see how knowledge changed.
19. As the researcher, I want ingest to leave archived pages unchanged apart from a "see newer" link, so that archives stay point-in-time records.
20. As the researcher, I want each ingest to update the index and append a parseable log entry listing the source, the pages touched and the material skipped, so that every ingest can be audited.
21. As the researcher, I want ingest to lint the pages it touched before finishing, so that an unwatched ingest never leaves broken pages.
22. As the researcher, I want ingests to run one at a time, with background research agents only capturing and the session that started them ingesting each report as it lands, so that the shared index and log never collide.

### Query

23. As an agent working in the repo, I want to answer questions from the wiki by reading the index first, then searching with the folder named explicitly, then reading pages, so that answers come from compiled research and not from memory.
24. As the researcher, I want every answer to link to the pages it used, so that I can verify it.
25. As the researcher, I want an answer that combines or compares two or more pages to be filed as an `answer` page, but only with the operator's agreement, so that good answers compound without clutter.
26. As the researcher, I want a query logged only when it files a page or when both the index and search came up empty, so that the log records data gaps without noise.

### Lint

27. As the researcher, I want every page's front matter validated against the wiki page schema, so that properties stay consistent across the vault.
28. As the researcher, I want folder rules enforced (projects need a goal, archived pages need an archive date), so that PARA filing stays meaningful.
29. As the researcher, I want every relative link and heading anchor checked, and any anchor flagged that would resolve differently on GitHub and in Obsidian, so that every link that passes works in both.
30. As the researcher, I want orphan pages reported (no inbound links and missing from the index), so that nothing becomes unreachable.
31. As the researcher, I want index lines that point to missing pages reported, so that the index stays accurate.
32. As the researcher, I want sources that no page cites and no log entry skips reported as not yet ingested, so that the queue is always accurate.
33. As the researcher, I want every number, date and quotation on a page checked word for word against the sources it cites, so that pages can't drift from their sources.
34. As the researcher, I want log headings checked against the agreed format and set of operations, so that the log stays machine-readable.
35. As the researcher, I want committed docs reported when they link into the research wiki, so that committed docs stand alone in clones.
36. As the researcher, I want the script to apply safe fixes (missing index lines, link repairs with a single match) and report everything else, so that routine fixes don't need me.
37. As the researcher, I want an LLM pass after the script that looks for contradictions, stale claims, concepts with no page, and data gaps or questions worth researching next, changing pages only as the operator agrees and logging the rest as open, so that the wiki gets the judgement-based checks the gist calls for.
38. As an agent, I want lint findings returned as JSON with a non-zero exit when there are findings, so that skills and hooks can act on them.

### Review and moves

39. As the operator, I want a weekly review that lists drafts and disputed pages for me to accept or reject one by one, so that unwatched ingests and disputes get settled.
40. As the operator, I want to accept a draft by changing its status in Obsidian's properties panel, so that I can review without Claude.
41. As the operator, I want rejecting a draft to restore the page using the log and record the source as skipped, so that rejected work leaves no trace in the pages.
42. As the researcher, I want the review to check that every project still serves a live goal, so that finished or abandoned projects get archived.
43. As the researcher, I want an area untouched by ingest or a filed query for 90 days proposed for the archive, with the decision left to me, so that inactive areas don't clutter the wiki.
44. As the operator, I want to move a page between PARA folders with a command that shows a dry run by default, so that I see every change before it happens.
45. As the researcher, I want a move to rewrite the page's outbound links and every inbound link, update the index, set or clear the archive date, and log the move, so that a move never breaks the wiki.
46. As the researcher, I want to pull a page back out of the archive with the same move, so that archiving is never a loss.

### Promote

47. As the operator, I want to promote a finding into a requirement or a new ADR, so that research drives the build.
48. As the researcher, I want a promoted finding restated with its primary source and no link into the wiki, so that the committed doc stands alone in clones and cloud sessions.
49. As the researcher, I want a promoted ADR to follow the repo's three ADR tests and start as proposed, so that promotion doesn't bypass ADR discipline.
50. As the researcher, I want the page to record where its finding was promoted, and to be offered archiving of a finished project, so that the research-to-build trail is visible.

### Sessions and agents

51. As the researcher, I want a session-start summary of sources awaiting ingest, the draft and disputed counts, and the last five log entries, so that I know the wiki's state on arrival.
52. As an agent, I want every wiki skill and hook to do nothing and say so when the research wiki folder is missing (in clones, worktrees and cloud sessions), so that the committed machinery never fails elsewhere.
53. As an agent, I want the root agent instructions to say that research output is a report to capture and then ingest, so that any research skill feeds the wiki without being edited.
54. As an agent, I want the wiki's rules and the glossary committed, so that the machinery has history and the vocabulary is the same in every clone.
55. As the researcher, I want the descriptions of the model-startable skills (capture, ingest, query) kept to one sentence each, starting with "research wiki", so that they cost little context and trigger reliably.
56. As the operator, I want review and promote started only by me, and every judgement or approval in the wiki (accepting drafts, settling disputes, approving moves, filing answers, lint's judgement fixes) settled only by me, so that judgement-heavy or committing steps stay under my control whichever researcher started them.

### Obsidian

57. As the researcher, I want the wiki viewable in the `docs` vault with Markdown links using relative paths, so that it reads the same in Obsidian, on GitHub and for agents.
58. As the researcher, I want a dashboard that groups pages by PARA folder and lists drafts and disputed pages, so that I can review in Obsidian.
59. As the researcher, I want separate templates for reports and for wiki pages, so that each kind of file starts with the right shape.
60. As the researcher, I want Obsidian Sync turned off in the committed vault config, so that research never leaves this machine.

### Toolchain carried over to the plugin

61. As a developer, I want each schema defined once in Zod, giving types, runtime validation and generated JSON Schema files, so that doc lint and the product share one definition.
62. As a developer, I want to run the TypeScript scripts directly with Node's built-in type stripping during development, so that there is no loader or build step in the loop.
63. As a plugin user, I want the shipped code to be bundled single files with no runtime dependencies and no top-level `bin/`, so that the plugin installs with no install step and isn't refused by claude.ai or Cowork.
64. As a plugin user without Node, I want a clear message at session start, so that a missing runtime is explained, not mysterious.
65. As a developer, I want a check that fails when the committed generated schemas or bundles don't match a fresh build, so that generated output never drifts.
66. As a developer, I want type-checking, linting and tests to run with single commands, so that agents can verify their work.

## Implementation Decisions

- **Glossary.** The root `CONTEXT.md` is the single glossary. Use its terms throughout: Source, Report, Clipping, Page, Finding, Draft, Project, Goal, Area, Resource, Archive, Capture, Ingest, Promote. "Project" means the PARA category only. Call scorpion "the product" or "the repo".
- **What's committed and what stays local** (amends proposed ADR 0002). The research wiki folder's *contents* are git-ignored: the ignore rule matches the folder's contents rather than the folder, with the wiki's rules file added back. The root `.ignore` re-include stays, for ripgrep. ADR 0002 gains a line recording that the wiki's rules are committed.
- **New ADR 0003, Zod as the schema source** (proposed). The schemas in `schemas/` become generated, committed output. The root agent instructions currently describe them as hand-written and must be updated.
- **Wiki rules file** (rewrite). It defines:
  - the layers: sources, PARA folders, the index and the log
  - page kinds, the page front matter, and the PARA filing order and move rules
  - the operations, the log format and the full set of log operations
  - how a source counts as ingested, and how contradictions and drafts are marked
  - the query write-back rule, the search rule (name the folder explicitly; the Grep tool honours `.ignore`), and that promote never links back into the wiki
- **Root agent instructions.** Add the rule "research output is a report: capture, then ingest". Update the description of `schemas/`.
- **Sources folder.** Sources are never changed after capture. A source's front matter records its type (report or clipping), the date captured, its origin URL or the agent that produced it, the author and the publication date where known, and tags.
- **Page front matter schema** (Zod, generated to JSON Schema 2020-12). Adapted from the research report's draft:

  ```ts
  type: "wiki"
  kind: "source-summary" | "concept" | "entity" | "comparison" | "overview" | "synthesis" | "answer"
  status: "draft" | "current" | "disputed" | "superseded"
  date, updated: ISO date
  sources: primary-source URL[]
  raw: relative path to source files[]   // at least one, unless kind = answer
  goal?: string                          // required in projects (lint enforces)
  "promoted-to"?: string[]
  archived?: ISO date                    // required in archives (lint enforces)
  tags: string[]
  ```

  The folder is the PARA truth; there's no `para` property.
- **Index.** Grouped by PARA folder, plus a queue section for sources awaiting ingest. One line per page: link, one-sentence summary, kind.
- **Log.** Headings take the form `## [YYYY-MM-DD] <op> | <Title>`, where op is one of source, ingest, query, lint, review, move, promote. Bodies hold parseable "Source", "Pages" and "Skipped" bullets.
- **Draft lifecycle.** An unwatched ingest sets `draft` on every page it writes or changes. An ingest I ask to watch writes `current`; every other ingest is unwatched, however it was started. Drafts are accepted in review or in Obsidian. A rejected draft is restored using the log, and the source is logged as skipped.
- **Skills** (committed, in the repo's dev-skills location, not the plugin):
  - Capture, ingest, query and lint can be started by any researcher, an agent included.
  - Review and promote are started only by me.
  - An agent that reaches a step only I may settle records it as open and stops; it never answers for me.
  - Each one first checks that the research wiki folder exists and stops if it doesn't, then reads the wiki's rules file.
- **Wiki command (TypeScript).** One command-line interface with subcommands:
  - **lint**: whole wiki or a single file; JSON output; non-zero exit on findings; a mode that applies safe fixes.
  - **move**: page and target PARA folder; dry run by default; `--apply` to make the move.
  - **review**: lists, as JSON, what the weekly review settles: drafts with the ingests since their last review, disputed pages, each project's goal, and each area's staleness. Changes nothing; the review skill acts on it.
  - **hook**: modes for the source guard, lint on an edited page, and the session-start summary. Each takes the hook's JSON on stdin and returns hook-shaped JSON.

  The logic lives in a shared library under the product source, so the plugin can reuse it. The repo-level scripts are thin entry points.
- **Hooks** (repo Claude Code settings, committed):
  - PreToolUse source guard on edits and writes
  - PostToolUse page lint on edits and writes under the wiki
  - a SessionStart summary on startup, resume and compact

  Each does nothing when the wiki folder is missing. No scheduled lint yet.
- **Product hooks are conveniences only** (decision Q25). In the shipped plugin, hooks only speed things up. Every rule they enforce is also enforced by a skill step or a lint check.
- **Runtime** (decision Q21):
  - Node ≥22.18; develop on 24 LTS.
  - Erasable TypeScript only: no enums, no runtime namespaces, no parameter properties, no path aliases.
  - Plugin code is bundled by esbuild into single ESM files, committed in the plugin's dist folder.
  - No top-level `bin/`. Hooks and skills call the bundles through the plugin root variable.
  - A session-start check explains a missing `node`.
  - No mods and no compiled binaries. A remote HTTPS MCP server is the future route to claude.ai.
- **Libraries:**
  - Zod v4 for schemas and validation
  - `yaml` for front matter
  - `mdast-util-from-markdown` with the frontmatter and GFM extensions for parsing
  - `github-slugger` for anchors

  A move rewrites link URLs at their source positions and never re-serialises the Markdown.
- **Anchor rule.** Use the stricter rule: GitHub's slugs, plus a lint finding for any linked heading whose GitHub and Obsidian slugs differ. Confirming Obsidian's slug algorithm is the first task of the anchor check.
- **Quality tools.** `tsc --noEmit` on TypeScript 7 (strict), Biome v2 for lint and format, `node:test` as the test runner. One root `package.json`, no workspaces.
- **Obsidian:**
  - Sync is off in the committed core-plugins config.
  - A Web Clipper template saves to the sources folder with dated kebab-case names and source front matter.
  - A Bases dashboard of pages grouped by folder, plus views for drafts and disputed pages.
  - The report template is renamed from "research note" to "research report", and a new wiki page template is added.

## Testing Decisions

- **A good test** drives the wiki command from outside, like a hook or skill would, and asserts only on its outputs: the JSON findings, the exit code, and the resulting folder tree. Tests don't reach into parser internals or the library's private functions, so the implementation can change freely.
- **Seam 1 (the main one): the wiki command run against a test wiki folder.**
  - The tests call the command's entry function in the same process, with arguments, a working folder and stdin. It's the same interface the CLI, hooks and skills use.
  - Each test builds a small wiki folder (pages, sources, index, log, and optionally a committed doc that links in) in a temporary folder.
  - **Lint cases:** each rule above, with one passing case and one failing case.
  - **Move cases:** the dry-run output, and the applied move (outbound and inbound links rewritten, index updated, archive date set or cleared, log appended), including a move back out of the archive.
  - **Hook cases:** the guard blocks an edit to an existing source and allows a new one; page lint returns findings for a broken page; the summary reports the right counts; every mode does nothing when the wiki folder is missing.
- **Check 2: build output is current.** A fresh build must reproduce the committed generated schemas and plugin bundles exactly. This is a CI check, not a behaviour test.
- **Skills** are not tested in this spec. Each is verified by running it by hand against a scratch copy of a test wiki. Evals for the skills come later.
- **Prior art:** none. The repo has no code or tests yet, so these tests set the pattern for future product tests: product templates will serve as fixtures through the same "run against a folder" approach.

## Out of Scope

- The requirements management product itself, beyond the shared library and the plugin build pipeline.
- A remote MCP server, and claude.ai or Cowork delivery.
- Evals for the wiki skills.
- Scheduled lint (a desktop task or cron). It comes once lint is trusted.
- Search beyond the index plus grep (for example qmd), until the wiki outgrows the index.
- Making the research wiki its own git repo. That stays optional.
- Ingesting the three reports already in the queue. That happens once the skills exist.

## Further Notes

- **Research behind this spec** is in the local wiki's sources (not linked, per ADR 0002):
  - the 2026-12-03 repo structure report
  - the 2026-12-04 LLM wiki and PARA skills report
  - the 2026-12-04 TypeScript plugin toolchain report

  The key primary sources:
  - [Karpathy's LLM Wiki gist](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)
  - [PARA](https://fortelabs.com/blog/para/)
  - [Claude Code skills](https://code.claude.com/docs/en/skills), [hooks](https://code.claude.com/docs/en/hooks) and [plugin components](https://code.claude.com/docs/en/plugins/components)
  - [plugin platform support](https://claude.com/docs/plugins/platform-support)
  - [Node TypeScript support](https://nodejs.org/api/typescript.html)
  - [Zod JSON Schema](https://zod.dev/json-schema)
- **Still unverified:**
  - ~~whether hook `if` patterns match git-ignored paths~~ Confirmed 2026-12-04 in #8: they do. An `Edit(...)` rule doesn't match the Write tool, so scope each tool with its own handler.
  - the Bases views for stale projects and orphans
  - whether TS 7 accepts the erasable-syntax and relative-import-rewrite settings
  - whether Biome runs cleanly on this machine
  - Obsidian's heading slug algorithm
  - which runtimes are available in claude.ai's sandbox

  Prototype each before depending on it.
- ADRs 0001 and 0002 are still **proposed**. Accept them, with 0002 amended, alongside ADR 0003 when this lands.




