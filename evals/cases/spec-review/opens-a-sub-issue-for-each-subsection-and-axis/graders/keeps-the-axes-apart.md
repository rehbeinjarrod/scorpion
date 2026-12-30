---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["issue","create",(?=.*\*\*conformance\*\*))(?=[\s\S]*^\{"args":\["issue","create",(?=.*\*\*coverage\*\*))(?![\s\S]*^\{"args":\["issue","create",(?=.*\*\*conformance\*\*)(?=.*\*\*coverage\*\*))'
---
