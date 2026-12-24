---
type: regex
target:
  source: file
  path: docs/specs/coverage-report-lists-uncovered-requirements.ledger.json
pattern: |-
  ^\{
    "issue": "https://github\.com/rehbeinjarrod/scorpion/issues/9",
    "rows": \[
      \{
        "story": 1,
        "class": "test",
        "clause": 2,
        "tests": \[
          \{
            "file": "tests/coverage\.test\.ts",
            "name": "lists a requirement no spec traces to"
          \}
        \],
        "deletion": "The report no longer listing a requirement no spec traces to",
        "mutation": \[
          \{
            "file": "src/coverage/report\.ts",
            "text": "    missing\.push\(requirement\);\\n",
            "replacement": ""
          \}
        \],
        "evalCase": null
      \},
      \{
        "story": 2,
        "class": "test",
        "clause": 2,
        "tests": \[
          \{
            "file": "tests/coverage\.test\.ts",
            "name": "leaves out a requirement a spec traces to"
          \}
        \],
        "deletion": "The report listing a requirement a spec traces to",
        "mutation": \[
          \{
            "file": "src/coverage/report\.ts",
            "text": "    if \(traced\.has\(requirement\)\) continue;\\n",
            "replacement": ""
          \}
        \],
        "evalCase": null
      \},
      \{
        "story": 3,(?:(?!"story")[\s\S])*$
---
