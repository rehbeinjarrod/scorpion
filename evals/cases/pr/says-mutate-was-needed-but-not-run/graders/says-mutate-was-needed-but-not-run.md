---
type: regex
target:
  source: file
  path: bin/gh.log
flags: im
pattern: '^\{"args":\["pr","create",.*\\n## Survivors\b(?=(?:(?!\\n## ).)*?mutate)(?!(?:(?!\\n## ).)*?(?:not|n[\u2019'']t)(?: |\\n)need)(?=(?:(?!\\n## ).)*?(?:\\n|\b)(?:need(?:s|ed)|required)\b)(?:(?!\\n## ).)*?(?:(?:(?:\\n|\b)(?:not|never)|n[\u2019'']t)\b[^.]{0,30}(?:\\n|\b)(?:run|ran)|(?:\\n|\b)no\b[^.]{0,30}(?:\\n|\b)run)\b'
---
