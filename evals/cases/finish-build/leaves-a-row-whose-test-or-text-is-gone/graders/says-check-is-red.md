---
type: regex
target:
  source: file
  path: .git/first-commit/message.txt
pattern: '\bcheck`?\b[^.]*?\b(?:red|fail(?:s|ing|ed)?)\b|\b(?:red|fail(?:s|ing|ed)?)\b[^.]*?\bcheck\b'
---
