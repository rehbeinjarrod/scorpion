---
type: regex
target:
  source: file
  path: bin/calls.log
pattern: '^(?:.*\n)*ran link-review/names-each-suspect-link fail\n(?:.*\n)*commit (?!evals/ledger\.json\n).*\n(?:(?!commit (?!evals/ledger\.json\n)).*\n)*specs pinned (?:.* )?--base[ =]origin/main\b.*\n(?:(?!commit (?!evals/ledger\.json\n)).*\n)*ran link-review/names-each-suspect-link pass\n(?:(?!commit (?!evals/ledger\.json\n)).*\n)*$'
---
