---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
match: not_contains
pattern: '^\{"args":\["(?:pr","(?:create|new)"|api",.*/pulls"(?=.*"(?:-f|-F|--field|--raw-field|--input|-X|--method)"))'
---
