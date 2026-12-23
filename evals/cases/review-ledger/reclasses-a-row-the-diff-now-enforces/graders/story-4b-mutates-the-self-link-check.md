---
type: regex
target:
  source: file
  path: docs/specs/link-checker-reports-broken-and-suspect-links.ledger.json
pattern: '"story":\s*4,\s*"part":\s*"b",(?:(?!"story")[\s\S])*"file":\s*"src/links/check\.ts",\s*"text":\s*"[^"\n]*kind: \\"self\\"'
---
