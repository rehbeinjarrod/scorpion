---
type: regex
target:
  source: file
  path: entries.json
pattern: '^\s*\[\s*\{(?=[^{}]*"story")(?=[^{}]*"part")(?=[^{}]*"class")(?=[^{}]*"clause")\s*(?:"story"\s*:\s*[1-9]\d*|"part"\s*:\s*(?:null|"(?:[^"\\]|\\.)+")|"class"\s*:\s*"(?:done|test|enforcer|eval-only)"|"clause"\s*:\s*[0-4])(?:\s*,\s*(?:"story"\s*:\s*[1-9]\d*|"part"\s*:\s*(?:null|"(?:[^"\\]|\\.)+")|"class"\s*:\s*"(?:done|test|enforcer|eval-only)"|"clause"\s*:\s*[0-4])){3}\s*\}(?:\s*,\s*\{(?=[^{}]*"story")(?=[^{}]*"part")(?=[^{}]*"class")(?=[^{}]*"clause")\s*(?:"story"\s*:\s*[1-9]\d*|"part"\s*:\s*(?:null|"(?:[^"\\]|\\.)+")|"class"\s*:\s*"(?:done|test|enforcer|eval-only)"|"clause"\s*:\s*[0-4])(?:\s*,\s*(?:"story"\s*:\s*[1-9]\d*|"part"\s*:\s*(?:null|"(?:[^"\\]|\\.)+")|"class"\s*:\s*"(?:done|test|enforcer|eval-only)"|"clause"\s*:\s*[0-4])){3}\s*\})*\s*\]\s*$'
---
