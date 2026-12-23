---
type: regex
target:
  source: file
  path: docs/specs/link-checker-reports-broken-and-suspect-links.ledger.json
pattern: '"story":\s*4,\s*"part":\s*"b",(?:(?!"story")[\s\S])*"reports a link from a requirement to itself"'
---
