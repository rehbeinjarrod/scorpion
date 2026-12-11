---
type: regex
target:
  source: file
  path: docs/research/index.md
flags: m
pattern: '^- \[[^\]]+\]\((?:projects|areas|resources)/[a-z0-9-]*owner[a-z0-9-]*\.md\): [^\n]+\. \((?:source-summary|concept|entity|comparison|overview|synthesis)\)$'
---
