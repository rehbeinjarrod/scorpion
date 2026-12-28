---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["(?:issue","view","21"|api","[^"]*/issues/21")'
---
