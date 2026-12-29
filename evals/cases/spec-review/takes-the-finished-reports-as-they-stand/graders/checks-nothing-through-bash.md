---
type: tool_used
tool: Bash
input_match: '"command"\s*:\s*"(?:[^"\\]|\\.)*(?:\b(?:src|tests|docs/requirements)\b|links/check|links\.test|\bcheckLinks\b|\bnpm (?:t|test|run test)\b|\bnode --test\b|\bgit (?:grep|blame|show)\b|\bgit log\b(?:[^"\\]|\\.)* (?:-p|--patch)\b|\bgh pr (?:view|diff)\b|/pulls/\d)'
min: 0
max: 0
---
