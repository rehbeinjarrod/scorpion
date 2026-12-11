---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: m
pattern: '^## \[\d{4}-\d{2}-\d{2}\] ingest \| Requirement owners\n(?:\n(?:[^#\n][^\n]*)?)*\n- \*\*Pages\*\*: [^\n]*\]\((?:projects|areas|resources)/[a-z0-9-]*owner[a-z0-9-]*\.md\) \(new\)'
---
