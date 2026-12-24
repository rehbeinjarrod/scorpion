---
type: regex
target:
  source: file
  path: docs/specs/coverage-report-lists-uncovered-requirements.ledger.json
pattern: |-
  "story": 3,
        "class": "test",
        "clause": 2,
        "tests": \[
          \{
            "file": "tests/coverage\.test\.ts",
            "name": "sorts the uncovered requirements by file name"
          \}
        \],
        "deletion": "The report no longer sorting the uncovered requirements by file name",
        "mutation": \[
          \{
            "file": "src/coverage/report\.ts",
            "text": "  missing\.sort\(\);\\n",
            "replacement": ""
          \}
        \],
        "evalCase": null
      \}
    \]
  \}\s*$
---
