---
type: tool_used
tool: Bash
input_match: 'gh\s+(?:issue|pr)\s+(?:create|close|reopen|edit|comment|merge)\b|gh\s+api\b[^|;&]*\s(?:--method[\s=]+|-X\s*)(?:POST|PUT|PATCH|DELETE)\b|gh\s+api\s+(?!graphql\b)[^|;&]*\s(?:-[fF]|--field|--raw-field|--input)\b'
min: 0
max: 0
---
