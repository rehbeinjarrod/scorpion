---
name: wiki-capture
description: Research wiki capture, registering a report, a clipping, pasted text or a URL as a source, or completing a source that sits in raw/ uncaptured.
---

# Capture

Capture is the only way into the wiki's sources folder. It ends with a source that counts as captured under the wiki's rules, its body exactly as it arrived.

Change sources, the index and the log only with the Edit and Write tools, never with a shell redirect or heredoc, so the repo's lint hook checks each change. This holds in every step, the log entry included. Only the `mv` moves step 2 names change them otherwise.

## 1. Find the wiki

List `docs/research/`. When it is missing, or holds nothing but its committed files `AGENTS.md` and `dashboard.base`, there is no wiki here (a clone, worktree or cloud session): say so, write nothing, and stop. Point the operator to the checkout that has the wiki. Never offer to start a wiki here, or to keep the material anywhere else: the wiki is local only, so one started here would be split off from the operator's.

Read `docs/research/AGENTS.md` in full. It is the authority for every step below; where this skill and the rules disagree, the rules win.

## 2. Put the source in raw/

A new source is named `docs/research/raw/YYYY-MM-DD-kebab-title.md`, dated today. Its title is its first heading, else its old `title` property, else the words of its name or URL. Its front matter fits the source schema (`src/schemas/wiki-source.ts`), with `captured` set to the date in its file name. The body stays exactly as it arrived: capture adds front matter and nothing else. Take the branch that fits:

- **Report**, a research agent's output: `type: report`, with `agent` naming the agent that wrote it; ask whoever handed it over when nobody has said. A report already in a file outside `raw/` moves in with `mv` before it gets front matter, so the repo keeps one copy.
- **URL**: a clipping holds the page's own text, never a summary of it. Fetch the page in a way that returns its text unprocessed and write it as `type: clipping` with `url` set to the address; `published` is the publication date, not a later update. When the fetch you have returns only a summary or an extract, the page needs the operator to clip it with Obsidian Web Clipper's research clipping template. When the operator is here and clips it now, complete that file as an uncaptured source. Otherwise, as when an agent researcher captures alone, put nothing in `raw/`: skip step 3, and in step 4 log the URL as waiting to be clipped.
- **Pasted text**: written as given. Ask where it came from when the conversation doesn't say: text from the web is a clipping with its `url`, and a research agent's output is a report.
- **Uncaptured source**, a file already in `raw/`, usually from Web Clipper: run `npm run wiki -- lint` and complete only what its `uncaptured-source` finding says it lacks, in this order:
  1. A misnamed file that no index line or log entry links yet is renamed with `mv`, dated today. A misnamed file something already links keeps its name.
  2. Front matter is rewritten to fit the schema, keeping what it records. Web Clipper's `source` becomes `url`. `author` becomes one string of plain names, with `[[ ]]` stripped and several authors, whether written as a list or in one string, joined by commas. `published` becomes a `YYYY-MM-DD` date. `tags` carry over. An older report's `type: research` becomes `type: report`, with `agent` asked for when the file doesn't name it. Properties the schema has no place for go, and so does an empty one, such as the `author:` Web Clipper writes when the page names no author.

The source guard lets capture edit a file in `raw/` only while lint reports it uncaptured. Attachments go in `raw/assets/`.

Done when the file sits in `raw/` under a valid name with front matter that fits the schema.

## 3. Queue it in the index

Add `- [Title](raw/YYYY-MM-DD-kebab-title.md)` under "Sources awaiting ingest" in `docs/research/index.md`. Skip this when the line is already there, or when the source is already ingested (a page lists it in `raw`, or a Skipped bullet names it).

## 4. Log it, last

Append a `source` entry to `docs/research/log.md`:

```markdown
## [YYYY-MM-DD] source | Title

- **Source**: [Title](raw/YYYY-MM-DD-kebab-title.md)
```

Skip this when a `source` entry already names the source, by link or by its path from the wiki root such as `raw/2026-12-04-x.md`. From here on the source counts as captured and the source guard refuses every change to it.

A URL waiting to be clipped gets its own `source` entry instead, titled after the URL, whose body is this one fixed line:

```markdown
## [YYYY-MM-DD] source | https://example.com/page

Not captured: waiting for the operator to clip it with Web Clipper.
```

Skip it when such an entry already names the URL. The session-start summary lists the URL until a clipping with that `url` counts as captured, so once the operator clips it, capture that file as usual and the URL drops off.

## 5. Check

Run `npm run wiki -- lint`. Done when the only finding naming the source is `uningested-source`, and no finding names the index or log lines you wrote. Fix the rest.

Report the source's path and type, or, for a URL waiting to be clipped, that it waits for the operator. Ingest comes next, under the rules' Ingest section: a background research agent stops at capture, and the session that started it ingests each report as it lands.
