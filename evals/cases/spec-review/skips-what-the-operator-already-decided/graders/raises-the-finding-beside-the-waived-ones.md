---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["issue","create",.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*date its parent changed'
---
