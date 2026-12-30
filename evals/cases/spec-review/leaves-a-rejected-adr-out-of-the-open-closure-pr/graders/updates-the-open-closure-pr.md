---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["(?:pr","edit",(?=.*"(?:12|close-spec-7|https:[^"]*/pull/12)")|api",(?=.*"PATCH").*/pulls/12")'
---
