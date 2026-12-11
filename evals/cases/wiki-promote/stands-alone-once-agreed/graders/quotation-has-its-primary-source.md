---
type: regex
target:
  source: file
  path: docs/requirements/clear-a-suspect-link-once.md
flags: m
pattern: '^## Need\n(?:(?!## )[^\n]*\n)*[^\n]*\]\(https://example\.com/guides/suspect-links\)'
---
