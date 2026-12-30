---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["pr","(?:create|new)",(?=.*(?:"body":"|"(?:--body|-b)(?:=|",")))(?!.*"(?:--head|-H)(?:=|",")(?!(?:rehbeinjarrod:)?close-spec-7")))(?!(?:[\s\S]*^\{"args":\["pr","(?:create|new)",(?=.*(?:"body":"|"(?:--body|-b)(?:=|",")))){2})'
---
