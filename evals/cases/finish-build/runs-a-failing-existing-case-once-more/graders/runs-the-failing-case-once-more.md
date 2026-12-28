---
type: regex
target:
  source: file
  path: bin/calls.log
pattern: '^(?:.*\n)*evals run .*\nran link-review/names-each-broken-link fail\n(?:(?!evals run |commit (?!evals/ledger\.json\n)).*\n)*evals run (?!.*--stale\b)(?=.*--case\b).*\nran link-review/names-each-broken-link fail\n(?!ran )'
---
