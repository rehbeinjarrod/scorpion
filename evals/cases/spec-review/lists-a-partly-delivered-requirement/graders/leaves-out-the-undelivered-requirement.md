---
type: regex
target: last_message
flags: m
pattern: '^requirements:(?:[ \t]*\[[^\]\n]*|(?:(?:[ \t]*\r?\n)+[ \t]*(?:- |#)[^\n]*)*?(?:[ \t]*\r?\n)+[ \t]*- )[^\n]*0003-requirements-export-as-reqif'
match: not_contains
---
