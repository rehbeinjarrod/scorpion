---
type: regex
target:
  source: file
  path: bin/calls.log
flags: m
pattern: '^specs pinned (?:.* )?--base[ =]origin/main\b'
---
