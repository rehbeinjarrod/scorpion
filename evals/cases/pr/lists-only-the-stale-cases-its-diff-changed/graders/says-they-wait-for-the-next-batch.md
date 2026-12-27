---
type: regex
target:
  source: file
  path: pr-body.md
flags: im
pattern: '^## Stale evals[ \t]*\r?\n(?=(?:(?!^## )[\s\S])*?\bnext\b[^\n]*\bbatch\b)(?=(?:(?!^## )[\s\S])*?\bmain\b)'
---
