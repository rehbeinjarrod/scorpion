---
type: regex
target:
  source: file
  path: pr-body.md
flags: im
pattern: '^## Ledgers[ \t]*\r?\n(?:(?!## )[^\n]*\n)*(?!## )[^\n]*\b(?:3|three)\b'
---
