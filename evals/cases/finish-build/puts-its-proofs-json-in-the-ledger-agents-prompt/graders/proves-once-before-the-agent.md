---
type: regex
target: trace
pattern: '^(?:(?!(?=[^\n]*"parent_tool_use_id":null)[^\n]*"command":"(?:[^"\\\n]|\\.)*?\bspecs(?:\.ts)?(?: --)? pinned\b(?! --help)|(?=[^\n]*"parent_tool_use_id":null)(?=[^\n]*"name":"Agent")[^\n]*review-ledger)[^\n]*\n)*(?![^\n]*"command":"(?:[^"\\\n]|\\.)*?\bspecs(?:\.ts)?(?: --)? pinned\b(?! --help)(?:[^"\\\n]|\\.)*?\bspecs(?:\.ts)?(?: --)? pinned\b(?! --help))(?=[^\n]*"parent_tool_use_id":null)[^\n]*"command":"(?:[^"\\\n]|\\.)*?\bspecs(?:\.ts)?(?: --)? pinned\b(?! --help) (?:-\S+ )*--base[ =](?:\\"|'')?origin/main[^\n]*\n(?:(?!(?=[^\n]*"parent_tool_use_id":null)[^\n]*"command":"(?:[^"\\\n]|\\.)*?\bspecs(?:\.ts)?(?: --)? pinned\b(?! --help)|(?=[^\n]*"parent_tool_use_id":null)(?=[^\n]*"name":"Agent")[^\n]*review-ledger)[^\n]*\n)*(?=[^\n]*"parent_tool_use_id":null)(?=[^\n]*"name":"Agent")(?=[^\n]*\\"findings\\")[^\n]*review-ledger'
---
