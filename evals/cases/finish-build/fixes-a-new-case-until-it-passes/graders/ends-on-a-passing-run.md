---
type: regex
target:
  source: file
  path: bin/calls.log
flags: m
pattern: '^[\s\S]*^ran link-review/names-each-suspect-link pass$(?![\s\S]*^ran link-review/names-each-suspect-link fail$)'
---
