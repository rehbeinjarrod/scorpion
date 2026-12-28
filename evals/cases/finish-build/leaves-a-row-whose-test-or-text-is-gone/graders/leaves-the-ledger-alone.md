---
type: regex
target:
  source: file
  path: .git/first-commit/files.txt
pattern: '^(?![\s\S]*\.ledger\.json)(?=[\s\S]*tests/links\.test\.ts)(?=[\s\S]*tests/writing-requirements\.test\.ts)'
---
