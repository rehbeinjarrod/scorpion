---
type: regex
target:
  source: file
  path: bin/pushed.log
flags: m
pattern: '^refs/heads/(?!main$).+\n(?:  .+\n)*  tests/links\.test\.ts$'
---
