---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: m
pattern: '^## \[\d{4}-\d{2}-\d{2}\] promote \| [^\n]+\n\n[^\n]*\]\(\.\./architecture/decisions/0005-store-each-link-once-in-the-child\.md\)[^\n]*\bnew ADR\b[^\n]*\n(?:\n(?:[^#\n][^\n]*)?)*\n- \*\*Pages\*\*: [^\n]*\]\(projects/link-checker\.md\) \(updated\)'
---
