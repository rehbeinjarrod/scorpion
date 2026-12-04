# scorpion

A requirements management product, built by agents from researched requirements and recorded decisions. One glossary covers the product and the repo that builds it, so each term means one thing everywhere.

## Language

### Research wiki

The **Research wiki** is the local-only knowledge base that research feeds and the build draws on. An agent maintains it, and it is filed by actionability (PARA).

#### Who works the wiki

**Operator**:
The human the wiki belongs to. Only the operator watches an ingest, accepts or rejects drafts, settles disputes, approves moves, agrees to file an answer or fix a lint finding, and promotes. An agent asked to do any of these says it isn't the operator and leaves the item open.
_Avoid_: the user, the human, owner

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
Research serving one named build goal, filed while that goal is live. Means the PARA category only, never the product.
_Avoid_: using "project" for scorpion itself (say "the product" or "the repo")

**Goal**:
The build outcome a project serves, ideally a requirement or ADR.
_Avoid_: objective, purpose

**Area**:
A standing domain of research with no end date.
_Avoid_: topic, domain

**Resource**:
Reference research on a topic, not tied to a goal.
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
