---
type: regex
target:
  source: file
  path: .git/first-commit/ledger.json
pattern: '"mutation": \[\s*\{\s*"file": "docs/requirements/linking-requirements\.md",\s*"text": "- Never link a requirement to itself",\s*"replacement": "- Link a requirement to itself freely"\s*\}\s*\]'
---
