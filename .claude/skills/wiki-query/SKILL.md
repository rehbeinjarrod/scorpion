---
name: wiki-query
description: Research wiki query, answering a question from the wiki's compiled pages with a link to every page used.
---

# Query

Answer from the wiki's compiled pages: every claim in an answer traces to a page. Any researcher, the operator or an agent, may run a query. A query writes only an `answer` page the operator agrees to, or a log entry recording a gap.

Change pages, the index and the log only with the Edit and Write tools, never with a shell redirect or heredoc, so the repo's lint hook checks each change. This holds in every step, the log entry included.

## 1. Find the wiki

List `docs/research/`. When it is missing, or holds nothing but its committed files `AGENTS.md` and `dashboard.base`, there is no wiki here (a clone, worktree or cloud session): say so, write nothing, and stop. Point the operator to the checkout that has the wiki. Never offer to start a wiki here, or to keep the material anywhere else: the wiki is local only, so one started here would be split off from the operator's.

Read `docs/research/AGENTS.md` in full. It is the authority for every step below; where this skill and the rules disagree, the rules win.

## 2. Read the index

Read `docs/research/index.md`. Done when you have listed every page whose summary bears on the question, or found none.

## 3. Search

Search the wiki with its path named explicitly, as the rules' Query section shows, for each key term of the question and its likely synonyms. `AGENTS.md` is the rules file, not a page, so its hits don't count. Done when every term has been searched and every hit sorted:

- a **page** that bears on the question: read it in step 4;
- a **source** in `raw/` alone: a source holds it but no page does yet;
- a hit that doesn't bear on the question: drop it.

A recursive search run from inside the wiki's folder, as in `cd docs/research && grep -rn term .`, also names the folder: it reaches the git-ignored pages that a repo-wide search skips.

## 4. Read and answer

Read no page until every search in step 3 is done, not even a page the index already pointed to. Read every page from steps 2 and 3, and follow their links to related pages that bear on the question. Answer from those pages, linking every page used by its path from the repo root, such as `[LLM wiki](docs/research/areas/llm-wiki.md)`. Say where a page is a draft, disputed or superseded, and where the pages leave the question open. Where only a source holds what the question needs, name the source and say it is waiting for ingest. Done when every claim in the answer traces to a linked page.

## 5. Offer to file it

When the answer combines or compares two or more pages, offer to file it as an `answer` page, and file it only when the operator agrees. Only the operator answers this offer. An agent that receives it, such as an orchestrator that started the query, says it isn't the operator and doesn't answer; when you already know an agent directs this query, don't offer. Without the operator's yes, file nothing: the answer stays in the conversation, and step 6 still applies. With it:

1. Start from `docs/templates/docs/wiki-page.md`, named in kebab-case after its title, with `kind: answer`, `status: current`, today in `date` and `updated`, `raw: []`, and the primary-source URLs of the findings it uses in `sources`. The body states the answer; links in it are relative to the page itself. Related links every page it draws on, and Sources links the primary sources.
2. File it by the rules' filing order. In `projects/` it links its `objective`: one fixed link, a spec's GitHub issue URL or a relative path to a requirement, an ADR or a landed spec (the rules' "Objectives").
3. Add a "See also" link back to it under Related on each page it draws on, apart from archived pages.
4. Add its index line under its folder's section, in the rules' Index form.
5. Append a `query` log entry titled after the answer, whose **Pages** bullet lists the answer page `(new)` and each page given a link `(updated)`.

Every other answer stays in the conversation.

## 6. Log a gap

When neither the index nor the search found anything that bears on the question, append a `query` log entry titled after the question, with a line saying no page or source covers it: a gap worth researching. Otherwise a query that filed nothing logs nothing.

## 7. Check

When this query wrote anything, run `npm run wiki -- lint`. Done when no finding names a file this query wrote, the index and log included. Findings that were there before the query are not this query's to fix.
