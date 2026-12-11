---
type: regex
target:
  source: file
  path: docs/research/areas/trace-links.md
flags: m
pattern: '^## Related\n(?:\n|- [^\n]*\n)*- \[[^\]]+\]\([^)]+\.md\)[^\n]*\n(?:\n)?- \[[^\]]+\]\([^)]+\.md\)'
---
