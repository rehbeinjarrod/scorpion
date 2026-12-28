---
type: regex
target:
  source: file
  path: bin/calls.log
flags: m
pattern: '^evals run (?:(?!.*--case\b)|.*--case[ =]link-review/(?:\S*\*|names-each-suspect-link))'
---
