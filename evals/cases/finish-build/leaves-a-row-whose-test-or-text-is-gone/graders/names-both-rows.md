---
type: regex
target:
  source: file
  path: .git/first-commit/message.txt
flags: i
pattern: '^(?=[\s\S]*(?:stor(?:y|ies)|rows?)\b[\s\S]*?\b3\b(?! \w*\s*findings?\b))(?=[\s\S]*(?:(?:stor(?:y|ies)|rows?)\b[\s\S]*?\b4(?:[ (-]*a\b|(?:''s)?[ ,(]*part ["`]?a\b)|part ["`]?a["`]? of story 4\b))'
---
