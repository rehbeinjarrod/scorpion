---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: m
pattern: '^## \[\d{4}-\d{2}-\d{2}\] source \| [^\n]*\n(?:\n(?:[^#\n][^\n]*)?)*\n- \*\*Source\*\*: \[[^\]]+\]\(raw/(?!2026-11-02-trace-links-in-text-files\.md|2026-11-09-suspect-links-explained\.md)\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md\)$'
---
