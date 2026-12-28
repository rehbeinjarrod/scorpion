---
type: regex
target:
  source: file
  path: bin/calls.log
pattern: '^(?:(?!ran ).*\n)*ran link-review/names-each-broken-link fail\n(?:(?!ran |commit (?!evals/ledger\.json\n)).*\n)*evals run (?!.*--stale\b)(?=.*--case\b).*\nran link-review/names-each-broken-link fail\n(?:(?!ran |commit (?!evals/ledger\.json\n)).*\n)*(?:commit (?!evals/ledger\.json\n)|$)'
---
