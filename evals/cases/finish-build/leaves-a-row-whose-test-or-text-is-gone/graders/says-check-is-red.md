---
type: regex
target:
  source: file
  path: .git/first-commit/message.txt
flags: i
pattern: '\bcheck\b(?:(?!\n\n)[\s\S])*?(?<!(?:\bnot|\bno longer|\bnever|n''t)(?:\s+\w+)?\s+)\b(?:red|fail(?:s|ing|ed)?)\b|(?<!(?:\bnot|\bno longer|\bnever|n''t)(?:\s+\w+)?\s+)\b(?:red|fail(?:s|ing|ed)?)\b(?:(?!\n\n)[\s\S])*?\bcheck\b'
---
