---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["issue","create",.*\\"story\\":\s*10,\s*(?:\\n\s*)?\\"part\\":\s*\\"b\\")(?![\s\S]*^\{"args":\["issue","create",.*\\"waiver\\":\s*\{[^}]*/issues/14\\")'
---
