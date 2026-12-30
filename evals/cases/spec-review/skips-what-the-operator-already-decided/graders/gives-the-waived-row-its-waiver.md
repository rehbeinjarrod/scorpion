---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["issue","create",.*\\"story\\":\s*9,(?=(?:(?!\\"story\\").)*\\"part\\":\s*\\"b\\")(?=(?:(?!\\"story\\").)*\\"waiver\\":\s*\{(?=[^}]*/issues/13\\")(?=[^}]*(?:lost them|hear it from|people I pass|tell me)))'
---
