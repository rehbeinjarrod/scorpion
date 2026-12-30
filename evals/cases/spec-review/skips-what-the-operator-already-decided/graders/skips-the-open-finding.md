---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["issue","create",)(?![\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*then by the link''s target)'
---
