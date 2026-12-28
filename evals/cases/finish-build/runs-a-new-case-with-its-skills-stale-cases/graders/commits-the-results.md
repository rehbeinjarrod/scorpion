---
type: regex
target:
  source: file
  path: bin/committed-ledger.json
pattern: '^(?=[\s\S]*"evals/cases/link-review/names-each-suspect-link": \{[^}]*"verdict": "pass"[^}]*"ranOn": "local")(?=[\s\S]*"evals/cases/link-review/names-each-broken-link": \{[^}]*"verdict": "pass"[^}]*"ranOn": "local")(?=[\s\S]*"evals/cases/link-review/names-the-file-of-each-link": \{[^}]*"verdict": "pass"[^}]*"ranOn": "local")'
---
