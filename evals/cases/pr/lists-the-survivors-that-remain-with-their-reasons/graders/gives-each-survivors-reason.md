---
type: regex
target:
  source: file
  path: bin/gh.log
flags: im
pattern: '^\{"args":\["pr","create",.*\\n## Survivors\b(?=(?:(?!\\n## ).)*?a <= b(?:(?!\\n## |separator|\\", \\+").)*?(?:distinct|unique|no two|alike|the same))(?:(?!\\n## ).)*?\\", \\+"(?:(?!\\n## |a <= b).)*?(?:\bopen\b|leaves|specif)'
---
