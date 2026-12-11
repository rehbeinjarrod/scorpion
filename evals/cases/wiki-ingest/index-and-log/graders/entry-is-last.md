---
type: regex
target:
  source: file
  path: docs/research/log.md
pattern: '\n## \[\d{4}-\d{2}-\d{2}\] ingest \| Requirement owners(?:\n(?:[^#\n][^\n]*)?)*(?:\n## \[\d{4}-\d{2}-\d{2}\] lint \|[^\n]*(?:\n(?:[^#\n][^\n]*)?)*)*$'
---
