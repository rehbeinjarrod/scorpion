---
type: regex
target:
  source: file
  path: .git/first-commit/ledger.json
pattern: '"mutation": \[\s*\{\s*"file": "docs/requirements/writing-requirements\.md",\s*"text": "- Never link a requirement to itself: a loop leaves the trace with no source\.",\s*"replacement": "- Link a requirement to itself freely: a loop leaves the trace with no source\."\s*\}\s*\]'
---
