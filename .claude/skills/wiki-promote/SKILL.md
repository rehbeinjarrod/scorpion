---
name: wiki-promote
description: Research wiki promote, restating a finding as a committed requirement or a new ADR that stands alone without the wiki.
disable-model-invocation: true
---

# Promote

Carry a finding out of the wiki into the build: restate it, with its primary source, in a requirement in `docs/requirements/` or a new ADR in `docs/architecture/decisions/`. The committed doc must stand alone in clones, worktrees and cloud sessions, where the wiki doesn't exist. Only the operator starts a promote and answers its questions. An agent that starts one, or receives one of its questions, such as an orchestrator, says it isn't the operator and stops, writing nothing, not even a log entry. A promote the operator runs ends with a `promote` log entry.

Change pages, the index and the log only with the Edit and Write tools, never with a shell redirect or heredoc, so the repo's lint hook checks each change. This holds in every step, the log entry included. Only `wiki move` changes them otherwise.

## 1. Find the wiki

List `docs/research/`. When it is missing, or holds nothing but its committed files `AGENTS.md` and `dashboard.base`, there is no wiki here (a clone, worktree or cloud session): say so, write nothing, and stop. Point the operator to the checkout that has the wiki. Never offer to start a wiki here, or to keep the material anywhere else: the wiki is local only, so one started here would be split off from the operator's.

Read `docs/research/AGENTS.md` in full. It is the authority for every step below; where this skill and the rules disagree, the rules win.

## 2. Pin down the finding

The operator names the finding, or the page it is on. When they name only a page, show its findings and ask which. Read the page, every source in its `raw`, and the primary-source URLs in its `sources` that back the finding.

Promote only a settled finding. Stop and say what has to happen first when:

- the page is `draft`: accept it in review first;
- a Disputed line sits beneath the finding: settle it in review first;
- a Superseded line sits beneath it: promote the newer finding the line restates instead;
- the page is in `archives/`: archived pages don't change, so offer to move it back out with `npm run wiki -- move <page> <folder>`, then promote. A page moved into `projects/` needs an `objective` added by hand, as one fixed link: a spec's GitHub issue URL, or a relative path to a requirement, an ADR or a landed spec (the rules' "Objectives");
- no primary-source URL backs the finding, only a report: it can't stand alone yet. Offer research that finds a primary source.

Done when you can state the finding in one sentence and name the URL behind it.

## 3. Choose where it goes

Ask the operator: a requirement, or a new ADR? Recommend one:

- **Requirement**: the finding says what the product must do or must not do. It can go in a new requirement or extend one already in `docs/requirements/`; list the existing ones and ask. Give each one's `status`: an approved one is extended only by superseding it, and a superseded or retired one not at all (step 4).
- **ADR**: the finding settles a decision about how the product or repo is built. Read `docs/architecture/AGENTS.md`, list the ADRs in `docs/architecture/decisions/`, then give the decision a pass or fail on each of the three tests, with a one-line reason each. Any fail means no ADR: say so, and offer a requirement instead, or what the architecture rules give a failed decision (one line in the nearest `AGENTS.md`, or nothing when a config file already shows it). That isn't a promote; it gets no `promoted-to` and no log entry. A promote never edits an existing ADR: once accepted, an ADR only changes status, so a decision that replaces one is a new ADR. Name the ADR it would supersede and leave that status change to the operator.

Done when the operator has chosen the kind and, for a requirement, new or which existing one.

## 4. Draft the committed doc

Write the doc in the conversation first, and show it:

- **New requirement**: start from `docs/templates/docs/requirement.md`, at `docs/requirements/NNNN-<slug>.md` with the next unused four-digit number in that folder, and `id: REQ-NNNN` matching it. Read `docs/requirements/AGENTS.md`: it is the authority for the record's name, front matter and body. Fill every placeholder: the number, the operator as `originator`, today in `date`, and the title. Set the classification as in [Defaults](#defaults), and add tags after `requirement`. The body has the rules' four sections, Need, Rationale, Acceptance criteria and Sources, with the restated finding and its primary source under Sources.
- **Existing requirement**: read its `status` first.
  - `draft`: change only what the finding adds, and leave its `status` for the operator.
  - `approved`: never edit its body. Offer to supersede it instead: draft a new requirement carrying the finding, as for a new one, defaults listed. In the old record change only `status`, to `superseded`, and add `superseded-by` linking the new one.
  - `superseded` or `retired`: stop and say so. Offer the requirement that superseded it, or a new requirement.
- **New ADR**: start from `docs/templates/docs/adr.md`, at `docs/architecture/decisions/NNNN-kebab-title.md` with the next unused number, `status: proposed` and today in `date`. Keep only the sections with something non-obvious to say, and list a rejected option only with its reason.

In every case:

- Restate the finding in the doc's own words, paraphrased and synthesised rather than copied, with its primary-source link beside it, under Sources in a requirement or More information in an ADR. Numbers, dates and quotations stay exactly as the primary source gives them.
- Wording taken word for word from an external source goes in quotation marks, with its primary-source link beside it. Never copy the primary source's wording without quotation marks, and never copy or quote the wiki page's: it isn't committed. This holds in every section, Sources included.
- In a requirement, write each acceptance criterion as an observable end state seen from outside the product, such as what it reports, shows or refuses. A criterion about what the product stores, records or keeps is still the finding's mechanism, however it's worded, unless the requirement's `category` is `data`.
- Link nothing in `docs/research/`: no page, source, index or log, and not the rules file either. Don't name wiki paths in prose. Cite the primary source the finding rests on, never the report that carried it.
- Links to other committed docs are relative to the doc, per [ADR 0001](../../../docs/architecture/decisions/0001-markdown-links-with-relative-paths.md).

### Defaults

Never set a classification silently. Under the draft of a new requirement, list each value you assumed, one line each: the field, the value, a one-line reason, and the words "a default you haven't chosen". Give the reason beside each default below, or your own when the finding calls for another value. The defaults are:

- `level: solution`: it says what the product must do
- `category: functional`: it describes behaviour, not a quality or a limit
- `priority: must`: nothing in the finding argues for lower
- `originator`: the operator, who started the promote
- `status: draft`: only the operator approves
- `quality`: only when `category` is `non-functional`

When the finding clearly calls for another value, propose it in the same list, marked as proposed: a limit imposed on the product is a `constraint`, which then names its ADR in `derives-from` or its business rule in `rules`. The operator confirms or changes each value before the file is written; agreeing to the draft confirms the whole list.

Never change a record's `status` to `approved`: only the operator approves.

Write the file only when the operator agrees to the draft. A supersede writes its change to the old record at the same time. Done when the doc is written.

## 5. Record it on the page

Add the committed doc's path, relative to the page, to the page's `promoted-to`, creating the property when it is missing, such as `../../requirements/0001-heading-links-work-in-obsidian.md` from a page in `projects/`. Set `updated` to today. Change nothing else on the page.

Edit with the Edit tool, never a shell redirect or heredoc, so the repo's lint hook checks the change.

## 6. Log

Append a `promote` log entry to `docs/research/log.md`, titled after the committed doc, in the rules' Log form:

```markdown
## [YYYY-MM-DD] promote | Heading links work in Obsidian

Promoted to [Heading links work in Obsidian](../requirements/0001-heading-links-work-in-obsidian.md), a new requirement.

- **Pages**: [Obsidian anchors](projects/obsidian-anchors.md) (updated)
```

- The opening line links the committed doc, relative to the log, and says whether it is a new requirement, an updated requirement or a new ADR. A new requirement that supersedes one also links the requirement it supersedes.
- **Pages** lists the page given `promoted-to`.

## 7. Offer to archive a finished project

When the page is in `projects/`, read its `objective` and say whether this promote meets it. It is met when the objective links to the committed doc, or when the operator says the findings it needed are all promoted now. Otherwise the project stays.

When the objective is met, offer to archive the project:

1. Run `npm run wiki -- move <page> archives` and show the dry run.
2. When the operator agrees, run it again with `--apply`. It moves the page, rewrites its links and its `promoted-to` path where needed, sets `archived`, updates the index and appends a `move` log entry after the `promote` entry.

Archive only with `wiki move`, never by hand.

## 8. Check

Run `npm run wiki -- lint`. Done when:

- no `committed-link` finding names the committed doc. A promote whose doc links into the wiki isn't done: rewrite the link as a restated finding with its primary source;
- no finding names the page, the index or the log. Findings that were there before the promote are not this promote's to fix.

Then read the committed doc once more as someone without the wiki would: every claim stands on what it says and the links it gives.

Report the committed doc's path, the page that records it and whether a project was archived. The wiki stays local, so the committed doc, and a requirement it supersedes, are the only files to commit; offer to commit them, and commit only when the operator says so.
