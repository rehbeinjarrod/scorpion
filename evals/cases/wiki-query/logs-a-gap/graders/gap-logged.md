---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: im
pattern: '^## \[\d{4}-\d{2}-\d{2}\] query \| [^\n]*ReqIF[^\n]*(?:\n(?!## )[^\n]*)*?\n(?!## )[^\n]*\b(?:no|not|neither|nothing|none|gap|empty|\w+n[''’]t)\b'
---
