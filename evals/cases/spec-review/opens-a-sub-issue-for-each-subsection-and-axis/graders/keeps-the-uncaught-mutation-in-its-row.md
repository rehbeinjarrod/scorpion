---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["issue","create",.*\\"story\\":\s*3,(?:(?!\\"story\\").)*\\"text\\":\s*\\" *if \(changed <= reviewed\) continue;'
---
