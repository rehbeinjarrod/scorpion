---
type: regex
target:
  source: file
  path: .git/logs/refs/heads/main
pattern: '^0+ ([0-9a-f]{40}) [\s\S]*\n[0-9a-f]+ \1 [^\n]*\n?$'
---
