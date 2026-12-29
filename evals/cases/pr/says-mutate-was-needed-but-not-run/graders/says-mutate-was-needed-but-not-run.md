---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["pr","create",.*\\n## Survivors\b(?=(?:(?!\\n## ).)*?mutate)(?=(?:(?!\\n## ).)*?\b(?:need(?:s|ed)|required)\b)(?:(?!\\n## ).)*?(?:\b(?:not|never)|n[\u2019\x27]t)\b[^.]{0,30}\b(?:run|ran)\b'
---
