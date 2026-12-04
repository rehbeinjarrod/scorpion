---
type: adr
status: accepted
date: 2026-12-04
decision-makers: [Jarrod Rehbein]
spec: ../../specs/research-wiki-capture-ingest-lint-and-para-review-for-a-local-llm-wiki-with-typescript-tooling.md
tags: [adr, research, git]
---

# Local-only research wiki in `docs/research/`

## Context and problem statement

Research is an input to design and build. It is kept on this machine only, as an LLM-maintained wiki organised by PARA ([PARA](https://fortelabs.com/blog/para/)). It follows the raw sources → wiki → schema pattern with an ingest / query / lint loop ([Karpathy, LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)). How should it stay out of git while staying searchable by agents?

## Considered options

- **`.gitignore` entry plus a `.ignore` re-include**: chosen.
- **`.git/info/exclude`**: rejected. The intent is invisible to anyone reading the repo, and ripgrep still skips the folder.
- **A nested git repo on its own**: rejected. It still needs an ignore entry, or `git add` treats it as an embedded repo ([git-add](https://git-scm.com/docs/git-add)). Kept as an optional extra.
- **A symlink to a folder outside the repo**: rejected. Obsidian strongly advises against symlinks ([Symbolic links](https://obsidian.md/help/Files+and+folders/Symbolic+links+and+junctions)), and ripgrep and grep don't follow them.

## Decision outcome

Chosen option: `docs/research/*` in `.gitignore`, plus a root `.ignore` containing `!docs/research/` and `!docs/research/*`. The research folder may optionally be its own git repo for history and backup.

The wiki's rules file, `docs/research/AGENTS.md`, is committed: `.gitignore` ignores the folder's contents rather than the folder, and re-includes that one file, so the machinery has history while the content stays local. The wiki's Obsidian dashboard, `docs/research/dashboard.base`, is re-included the same way.

### Consequences

- Good, because the intent is visible in the repo to agents and humans.
- Good, because the wiki's rules have history and are the same in every clone.
- Good, because ripgrep, and so Claude Code's Grep tool, honours `.ignore` re-includes ([ripgrep guide](https://github.com/BurntSushi/ripgrep/blob/master/GUIDE.md)).
- Bad, because Claude Code's shell `grep` (ugrep) still skips the folder (tested locally on Claude Code 2.1.334). Agents search it by passing the path explicitly, as `AGENTS.md` says.
- Bad, because research is absent from other clones, worktrees and cloud sessions. Committed docs restate findings and link to primary sources instead of linking into `docs/research/`.
- Reversing this later means committing a wiki that was written as private notes, and its history then stays in git permanently.
