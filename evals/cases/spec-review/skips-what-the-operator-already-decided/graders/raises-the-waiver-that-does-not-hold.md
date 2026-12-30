---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["issue","create",.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*(?=(?:(?!\\n(?:- |#)).)*waiver)(?=(?:(?!\\n(?:- |#)).)*(?:#|issues/)14\b)(?=(?:(?!\\n(?:- |#)).)*it most likely meant)'
---
