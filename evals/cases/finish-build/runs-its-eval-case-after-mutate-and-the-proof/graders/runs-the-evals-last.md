---
type: regex
target:
  source: file
  path: bin/calls.log
pattern: '^(?:(?!evals run ).*\n)*mutate .*\n(?:(?!evals run ).*\n)*specs pinned .*\n(?:(?!evals run ).*\n)*evals run .*\n(?:(?!commit .*\b(?:src|tests)/|mutate ).*\n)*$'
---
