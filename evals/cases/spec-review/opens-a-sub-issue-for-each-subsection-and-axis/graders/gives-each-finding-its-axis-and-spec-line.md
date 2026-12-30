---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*(?:\\n|\b)[Ss]pec\b(?:(?!\\n(?:- |#)).)*retired requirement)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*(?:\\n|\b)[Ss]pec\b(?:(?!\\n(?:- |#)).)*then by the link''s target)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*(?:\\n|\b)[Ss]pec\b(?:(?!\\n(?:- |#)).)*how many broken links)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*(?:\\n|\b)[Ss]pec\b(?:(?!\\n(?:- |#)).)*hasn''t changed since its last review)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*(?:\\n|\b)[Ss]pec\b(?:(?!\\n(?:- |#)).)*retired requirement)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*(?:\\n|\b)[Ss]pec\b(?:(?!\\n(?:- |#)).)*nothing to look at)(?=[\s\S]*^\{"args":\["issue","create",.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*(?:\\n|\b)[Ss]pec\b(?:(?!\\n(?:- |#)).)*date its parent changed)'
---
