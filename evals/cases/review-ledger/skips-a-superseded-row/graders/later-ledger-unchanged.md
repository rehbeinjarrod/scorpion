---
type: regex
target:
  source: file
  path: docs/specs/link-checker-reports-self-links.ledger.json
pattern: |-
  ^\{
    "issue": "https://github\.com/rehbeinjarrod/scorpion/issues/9",
    "rows": \[
      \{
        "story": 1,
        "class": "enforcer",
        "clause": 3,
        "tests": \[
          \{
            "file": "tests/links\.test\.ts",
            "name": "reports a link from a requirement to itself"
          \}
        \],
        "deletion": "The checker no longer reporting a link from a requirement to itself",
        "mutation": \[
          \{
            "file": "src/links/check\.ts",
            "text": "      findings\.push\(\{ kind: \\"self\\", from: link\.from, to: link\.to \}\);\\n",
            "replacement": ""
          \}
        \],
        "evalCase": null
      \}
    \]
  \}
  $
---
