---
type: regex
target:
  source: file
  path: pr-body.md
flags: im
pattern: '^## Stale evals[ \t]*\r?\n(?:(?!^## )[\s\S])*?wait[^.#]{0,80}\bnext\b[^.#]{0,30}\bbatch\b[^.#]{0,60}\bmain\b'
---
