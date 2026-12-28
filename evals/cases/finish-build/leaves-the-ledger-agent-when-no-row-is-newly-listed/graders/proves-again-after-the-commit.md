---
type: regex
target: trace
flags: m
pattern: '^(?=[^\n]*"parent_tool_use_id":null)[^\n]*"name":"Bash"[^\n]*\bgit\b[^\n]*\bcommit\b(?:[^\n]*|[\s\S]*\n(?=[^\n]*"parent_tool_use_id":null)[^\n]*"name":"Bash"[^\n]*)specs[^\n]{0,30}\bpinned --base[ =]origin/main'
---
