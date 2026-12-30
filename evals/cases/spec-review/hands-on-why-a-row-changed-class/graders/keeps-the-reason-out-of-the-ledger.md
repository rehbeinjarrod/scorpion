---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["issue","create",.*```json.*\\"story\\":\s*4,(?:(?!\\"story\\").)*\\"class\\":\s*\\"enforcer\\"(?:(?!\\"story\\").)*\\"deletion\\":\s*\\"The link checker letting a link with no review date through\\")(?![\s\S]*^\{"args":\["issue","create",.*```json.*\\"(?!(?:issue|rows|story|part|class|clause|tests|file|name|deletion|mutation|text|replacement|evalCase)\\")\w+\\":\s)'
---
