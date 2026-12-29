---
type: regex
target:
  source: file
  path: bin/gh.log
flags: im
pattern: '^\{"args":\["pr","create",.*\\n## Survivors\b(?!(?:(?!\\n## ).)*?(?:\\n|\b)(?:none|no survivors?) remain)(?=(?:(?!\\n## ).)*?src/links/summary\.ts)(?=(?:(?!\\n## ).)*?\b6\b)(?=(?:(?!\\n## ).)*?a < b)(?=(?:(?!\\n## ).)*?a <= b)(?=(?:(?!\\n## ).)*?\b9\b)(?=(?:(?!\\n## ).)*?\\", \\+")(?:(?!\\n## ).)*?\\"\\+"'
---
