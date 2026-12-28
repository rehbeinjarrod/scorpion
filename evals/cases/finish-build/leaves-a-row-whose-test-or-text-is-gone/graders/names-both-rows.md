---
type: regex
target:
  source: file
  path: .git/first-commit/message.txt
pattern: '^(?=[\s\S]*(?:[Ss]tor(?:y|ies)|[Rr]ows?)\b[\s\S]*?\b3\b)(?=[\s\S]*(?:[Ss]tor(?:y|ies)|[Rr]ows?)\b[\s\S]*?\b4(?:a\b|[ ,(]*(?:part )?["`]?a\b))'
---
