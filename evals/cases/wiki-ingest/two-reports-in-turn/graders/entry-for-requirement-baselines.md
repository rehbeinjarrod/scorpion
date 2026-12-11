---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: m
pattern: '^## \[\d{4}-\d{2}-\d{2}\] ingest \| Requirement baselines\n(?:\n(?:[^#\n][^\n]*)?)*\n- \*\*Source\*\*: \[Requirement baselines\]\(raw/2026-12-05-requirement-baselines\.md\)$'
---
