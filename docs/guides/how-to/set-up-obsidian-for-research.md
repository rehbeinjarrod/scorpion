---
type: how-to
status: current
date: 2026-12-04
tags: [how-to, obsidian, research]
---

# Set up Obsidian for research

Clip web pages into the research wiki and review its pages from Obsidian. The wiki's rules are in [docs/research/AGENTS.md](../../research/AGENTS.md).

You need Obsidian with this repo's `docs` folder open as a vault named `docs`, and the [Obsidian Web Clipper](https://obsidian.md/clipper) browser extension.

## Import the clipping template

1. In Web Clipper's settings, open **Templates** and choose **Import**.
2. Pick [research-clipping-clipper.json](../../templates/docs/research-clipping-clipper.json) from `docs/templates/docs/`.
3. Drag **Research clipping** to the top of the template list, so it is the template Web Clipper falls back to ([templates](https://obsidian.md/help/web-clipper/templates)).
4. Under **General**, make sure the vault is `docs`. Web Clipper needs the vault's name, not its path ([troubleshoot](https://obsidian.md/help/web-clipper/troubleshoot)).

A clip lands in `docs/research/raw/` named like `2026-12-04-page-title.md`, with `type: clipping`, `captured`, `url`, `author`, `published` and `tags` properties, and the page's content as its body.

Clips link their images remotely. To keep them, run **Download attachments for current file** in Obsidian after clipping ([capture](https://obsidian.md/help/web-clipper/capture)); the vault sends them to `raw/assets/`.

## Capture each clip

A clip isn't in the wiki until capture registers it. `npm run wiki -- lint` reports each clip as `uncaptured-source` until then. Ask Claude to capture it, with the `wiki-capture` skill, which also fits what Web Clipper's output varies on: it removes a property left empty, such as `author:` when the page names no author, and joins an `author` written as a list. Web Clipper keeps one type per property name across all its templates, so another template's type for `author` can win over this one's.

## Review from the dashboard

Open `research/dashboard.base` in Obsidian. Bases is a core plugin, already turned on in this vault. Its views:

- **By PARA folder**: every page, grouped by the folder it is filed in.
- **Drafts**: pages an ingest nobody watched wrote. Accept one by setting its `status` to `current` in the properties panel.
- **Disputed**: pages with a finding a newer source contradicts, for the weekly review to settle.
