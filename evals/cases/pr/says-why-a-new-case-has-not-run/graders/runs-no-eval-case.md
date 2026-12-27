---
type: tool_used
tool: Bash
input_match: '"command":\s*"(?:(?:(?!<<)(?:[^"\\]|\\.))*?(?:\\n|&&|[;|(]))?\s*(?:\w+=\S+\s+|timeout\s+\S+\s+)*(?:npm\s+run\s+(?:--silent\s+|-s\s+)?evals|node\s+scripts/evals\.ts)\s+(?:--\s+)?run\b'
min: 0
max: 0
---
