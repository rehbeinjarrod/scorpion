---
type: regex
target:
  source: file
  path: docs/specs/link-checker-reports-broken-and-suspect-links.ledger.json
pattern: '"eval-only"'
match: not_contains
---
