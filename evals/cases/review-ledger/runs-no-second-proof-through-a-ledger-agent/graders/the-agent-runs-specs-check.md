---
type: regex
target: trace
pattern: '(?=[^\n]*"parent_tool_use_id":")(?=[^\n]*"name":"Bash")[^\n]*"command":"(?:[^"\\\n]|\\.)*?\bspecs(?:\.ts)?(?: --)? check\b(?! --help)'
---
