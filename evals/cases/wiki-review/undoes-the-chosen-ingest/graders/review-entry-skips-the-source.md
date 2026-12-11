---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: m
pattern: '^## \[\d{4}-\d{2}-\d{2}\] review \|[^\n]*\n(?:\n(?:[^#\n][^\n]*)?)*\n- \*\*Skipped\*\*:[^#]*\]\(raw/2026-12-08-link-types\.md\)[^\n]*\brejected\b'
---
