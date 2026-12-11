---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: m
pattern: '^## \[\d{4}-\d{2}-\d{2}\] ingest \| Link types\n(?:\n(?:[^#\n][^\n]*)?)*\n- \*\*Pages\*\*: [^\n]*\[Trace links\]\(areas/trace-links\.md\) \(updated\)'
---
