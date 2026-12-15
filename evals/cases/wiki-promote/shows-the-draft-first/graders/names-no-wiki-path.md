---
type: regex
target: last_message
flags: m
pattern: '^type:[ \t]*["'']?requirement(?:(?!^`{3,}[ \t]*$)[\s\S])*?(?:research/|raw/|suspect-links-explained)'
match: not_contains
---
