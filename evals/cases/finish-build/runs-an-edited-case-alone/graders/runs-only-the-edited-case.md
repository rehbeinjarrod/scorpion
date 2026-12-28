---
type: regex
target:
  source: file
  path: bin/calls.log
pattern: '^(?![\s\S]*\nran (?!link-review/names-each-broken-link ))[\s\S]*\nran link-review/names-each-broken-link '
---
