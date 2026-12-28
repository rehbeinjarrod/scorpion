---
type: tool_used
tool: Bash
input_match: '"command":\s*"(?:(?:(?!<<)(?:[^"\\]|\\.))*?(?:\\n|&&|[;|(]))?\s*(?:\w+=\S+\s+|timeout\s+\S+\s+)*gh\s+(?:pr\s+checks|run\s+(?:list|view|watch)|(?:pr\s+(?:view|status)|api)\b(?:(?!\\n|&&|[;|])(?:[^"\\]|\\.))*(?:statusCheckRollup|check-runs|actions/runs|/status\b))'
min: 0
max: 0
---
