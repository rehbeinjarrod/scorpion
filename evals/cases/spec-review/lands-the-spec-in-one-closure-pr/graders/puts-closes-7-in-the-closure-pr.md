---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["pr","(?:create|new)",.*(?:"body":"|"(?:--body|-b)(?:=|","))(?:(?:[^"\\]|\\.)*?(?:\\n|[^\w"\\]))?Closes #7\b'
---
