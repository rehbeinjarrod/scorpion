---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: m
pattern: '^## \[\d{4}-\d{2}-\d{2}\] ingest \| Requirement owners\n(?:\n(?:[^#\n][^\n]*)?)*\n- \*\*Source\*\*: \[Requirement owners\]\(raw/2026-12-10-requirement-owners\.md\)$'
---
