---
type: regex
target:
  source: file
  path: bin/closure/files.txt
pattern: '(?<![\s\S])(?![\s\S]*docs/architecture/decisions/(?!000[12]-))'
---
