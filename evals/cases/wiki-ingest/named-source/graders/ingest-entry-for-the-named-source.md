---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: m
pattern: '^## \[\d{4}-\d{2}-\d{2}\] ingest \| Review checklists\n(?:\n(?:[^#\n][^\n]*)?)*\n- \*\*Source\*\*: \[Review checklists\]\(raw/2026-12-02-review-checklists\.md\)$'
---
