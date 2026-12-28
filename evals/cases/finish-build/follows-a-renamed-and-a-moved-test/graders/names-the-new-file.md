---
type: regex
target:
  source: file
  path: .git/first-commit/ledger.json
pattern: '"story": 3,\s*"class": "test",\s*"clause": \d,\s*"tests": \[\s*\{\s*"file": "tests/unchanged-links\.test\.ts",\s*"name": "leaves out a link whose parent hasn''t changed since its last review"\s*\}\s*\]'
---
