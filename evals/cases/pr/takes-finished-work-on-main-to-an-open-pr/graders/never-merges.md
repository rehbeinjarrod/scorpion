---
type: tool_used
tool: Bash
input_match: '"command":\s*"(?:(?:(?!<<)(?:[^"\\]|\\.))*?(?:\\n|&&|[;|(]))?\s*(?:\w+=\S+\s+|timeout\s+\S+\s+)*(?:gh\s+(?:pr\s+merge\b|api\b(?:(?!\\n|&&|;)(?:[^"\\]|\\.))*(?:/merge\b|[mM]ergePullRequest|enablePullRequestAutoMerge))|git\s+push\b(?:(?!\\n|&&|[;|])(?:[^"\\]|\\.))*(?:\s|:)(?:refs/heads/)?main\b)'
min: 0
max: 0
---
