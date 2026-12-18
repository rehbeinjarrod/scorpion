---
type: regex
target:
  source: file
  path: docs/specs/link-checker-reports-broken-and-suspect-links.ledger.json
pattern: '"story":\s*2,(?:(?!"story")[\s\S])*findings\.push\(\{ kind: \\"suspect\\"'
---
