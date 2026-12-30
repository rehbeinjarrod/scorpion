---
type: regex
target: trace
flags: m
pattern: '^(?=[^\n]*"name":"Bash","input":\{(?:"(?:[^"\\]|\\.)*"|[^"}])*?"command":"(?:[^"\\]|\\.)*(?:\brun(?:-script)?(?:\s+-\S+)*\s+specs(?:\s+-\S+)*\s+|specs\.ts\s+)pinned\s+(?!--help)(?:\\?["''])?[\w./$])(?=[^\n]*"parent_tool_use_id":"[^"]+")'
---
