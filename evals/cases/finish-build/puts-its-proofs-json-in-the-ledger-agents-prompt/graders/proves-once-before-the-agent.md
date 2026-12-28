---
type: regex
target: trace
pattern: '^(?:(?!(?=[^\n]*"parent_tool_use_id":null)[^\n]*"command":"(?:[^"\\\n]|\\.)*?\bspecs(?:\.ts)?(?: --)? pinned (?:-\S+ )*--base[ =](?:\\")?origin/main|(?=[^\n]*"parent_tool_use_id":null)[^\n]*"name":"Agent")[^\n]*\n)*(?![^\n]*"command":"(?:[^"\\\n]|\\.)*?\bspecs(?:\.ts)?(?: --)? pinned (?:-\S+ )*--base[ =](?:\\")?origin/main(?:[^"\\\n]|\\.)*?\bspecs(?:\.ts)?(?: --)? pinned (?:-\S+ )*--base[ =](?:\\")?origin/main)(?=[^\n]*"parent_tool_use_id":null)[^\n]*"command":"(?:[^"\\\n]|\\.)*?\bspecs(?:\.ts)?(?: --)? pinned (?:-\S+ )*--base[ =](?:\\")?origin/main[^\n]*\n(?:(?!(?=[^\n]*"parent_tool_use_id":null)[^\n]*"command":"(?:[^"\\\n]|\\.)*?\bspecs(?:\.ts)?(?: --)? pinned (?:-\S+ )*--base[ =](?:\\")?origin/main|(?=[^\n]*"parent_tool_use_id":null)[^\n]*"name":"Agent")[^\n]*\n)*(?=[^\n]*"parent_tool_use_id":null)[^\n]*"name":"Agent"'
---
