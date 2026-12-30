---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '(?<![\s\S])(?=[\s\S]*^\{"args":\["issue","create",(?=.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*retired requirement)(?!.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*then by the link''s target)(?!.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*how many broken links))(?=[\s\S]*^\{"args":\["issue","create",(?=.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*then by the link''s target)(?=.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*how many broken links)(?!.*\*\*conformance\*\*(?:(?!\\n(?:- |#)).)*retired requirement))(?=[\s\S]*^\{"args":\["issue","create",(?=.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*hasn''t changed since its last review)(?=.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*retired requirement)(?!.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*nothing to look at)(?!.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*date its parent changed))(?=[\s\S]*^\{"args":\["issue","create",(?=.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*nothing to look at)(?=.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*date its parent changed)(?!.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*hasn''t changed since its last review)(?!.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*retired requirement))'
---
