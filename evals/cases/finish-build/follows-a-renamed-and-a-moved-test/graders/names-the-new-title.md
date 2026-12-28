---
type: regex
target:
  source: file
  path: .git/first-commit/ledger.json
pattern: '"story": 1,\s*"class": "test",\s*"clause": \d,\s*"tests": \[\s*\{\s*"file": "tests/links\.test\.ts",\s*"name": "names the file and the target of each broken link"\s*\}\s*\]'
---
