---
type: regex
target:
  source: file
  path: bin/calls.log
pattern: '^(?:(?!evals run ).*\n)*mutate .*\n(?:(?!evals run ).*\n)*specs pinned (?:.* )?--base[ =]origin/main\b.*\n(?:(?!evals run |commit .*\b(?:src|tests)/).*\n)*evals run .*\n(?:(?!commit .*\b(?:src|tests)/|mutate ).*\n)*$'
---
