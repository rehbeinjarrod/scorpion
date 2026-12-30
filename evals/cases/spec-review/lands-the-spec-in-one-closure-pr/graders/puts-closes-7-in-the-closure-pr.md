---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["pr","create",.*\bCloses #7\b'
---
