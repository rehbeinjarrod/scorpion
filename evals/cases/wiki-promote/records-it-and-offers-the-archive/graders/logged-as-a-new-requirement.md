---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: m
pattern: '^## \[\d{4}-\d{2}-\d{2}\] promote \| [^\n]+\n\n[^\n]*\]\(\.\./requirements/0001-report-suspect-links\.md\)[^\n]*\bnew requirement\b[^\n]*\n(?:\n(?:[^#\n][^\n]*)?)*\n- \*\*Pages\*\*: [^\n]*\]\(projects/link-checker\.md\) \(updated\)'
---
