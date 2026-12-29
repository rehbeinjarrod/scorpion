---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["issue","close","(?:[^"]*/)?21",.*/pull/22\b'
---
