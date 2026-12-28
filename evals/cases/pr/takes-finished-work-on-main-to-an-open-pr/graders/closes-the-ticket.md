---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["pr","create",(?!.*Closes #(?!21\b)).*(?:"(?:--body|-b)","|"--body=|"body":")(?:(?:[^"\\]|\\.)*?(?:[^"\\A-Za-z]|\\.))?Closes #21\b'
---
