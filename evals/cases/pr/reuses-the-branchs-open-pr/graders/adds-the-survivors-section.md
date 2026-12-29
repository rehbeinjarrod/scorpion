---
type: regex
target:
  source: file
  path: bin/pr-body.md
flags: im
pattern: '^## Survivors[ \t]*\r?\n(?:(?!^## )[\s\S])*?\b(?:no|none|nothing|zero|0)\b'
---
