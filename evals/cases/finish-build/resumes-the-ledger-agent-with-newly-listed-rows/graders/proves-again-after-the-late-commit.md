---
type: regex
target: trace
flags: m
pattern: '^(?=[^\n]*"parent_tool_use_id":null)[^\n]*"command":"(?:[^"\\\n]|\\.)*?\bspecs(?:\.ts)?(?: --)? pinned (?:-\S+ )*--base[ =](?:\\")?origin/main[\s\S]*\n^(?=[^\n]*"parent_tool_use_id":null)[^\n]*"name":"Agent"[\s\S]*\n^(?=[^\n]*"parent_tool_use_id":null)[^\n]*"command":"(?:[^"\\\n]|\\.)*?(?:\b|\\n)git (?:-[cC] \S+ )*commit\b(?:[^"\\\n]|\\.)*?(?:[\s\S]*\n^(?=[^\n]*"parent_tool_use_id":null)[^\n]*"command":"(?:[^"\\\n]|\\.)*?)?\bspecs(?:\.ts)?(?: --)? pinned (?:-\S+ )*--base[ =](?:\\")?origin/main'
---
