---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*how many broken links'
---
