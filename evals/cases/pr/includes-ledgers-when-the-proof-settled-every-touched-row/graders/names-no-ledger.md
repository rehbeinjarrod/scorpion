---
type: regex
target:
  source: file
  path: pr-body.md
flags: im
match: not_contains
pattern: '^## Ledgers[ \t]*\r?\n(?:(?!## )[^\n]*\n)*(?!## )[^\n]*link-checker-reports-broken-and-suspect-links'
---
