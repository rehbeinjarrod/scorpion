---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["pr","create",(?=.*"(?:--head[=",]+|-H",")close-spec-7"))(?!(?:[\s\S]*^\{"args":\["pr","create",){2})'
---
