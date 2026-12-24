---
type: regex
target:
  source: file
  path: docs/specs/link-checker-reports-broken-and-suspect-links.ledger.json
pattern: |-
  ^\{
    "issue": "https://github\.com/rehbeinjarrod/scorpion/issues/7",
    "rows": \[
      \{
        "story": 1,
        "class": "test",
        "clause": 2,
        "tests": \[
          \{
            "file": "tests/links\.test\.ts",
            "name": "names each link whose target doesn't exist, with its file"
          \}
        \],
        "deletion": "The checker no longer reporting a link whose target doesn't exist",
        "mutation": \[
          \{
            "file": "src/links/check\.ts",
            "text": "      findings\.push\(\{ kind: \\"broken\\", from: link\.from, to: link\.to \}\);\\n",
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
            "file": "tests/links\.test\.ts",
            "name": "reports a link as suspect once its parent changes after its last review"
          \}
        \],
        "deletion": "The checker no longer marking a link suspect when its parent changes",
        "mutation": \[
          \{
            "file": "src/links/check\.ts",
            "text": "    findings\.push\(\{ kind: \\"suspect\\", from: link\.from, to: link\.to \}\);\\n",
            "replacement": ""
          \}
        \],
        "evalCase": null
      \},
      \{
        "story": 3,
        "class": "test",
        "clause": 2,
        "tests": \[
          \{
            "file": "tests/links\.test\.ts",
            "name": "leaves out a link whose parent hasn't changed since its last review"
          \}
        \],
        "deletion": "The checker reporting a link whose parent hasn't changed",
        "mutation": \[
          \{
            "file": "src/links/check\.ts",
            "text": "    if \(changed <= link\.reviewed\) continue;\\n",
            "replacement": ""
          \}
        \],
        "evalCase": null
      \},
      \{
        "story": 4,
        "part": "a",
        "class": "test",
        "clause": 1,
        "tests": \[
          \{
            "file": "tests/writing-requirements\.test\.ts",
            "name": "the rules for writing requirements say never to link a requirement to itself"
          \}
        \],
        "deletion": "The rules for writing requirements no longer saying never to link a requirement to itself",
        "mutation": \[
          \{
            "file": "docs/requirements/writing-requirements\.md",
            "text": "- Never link a requirement to itself",
            "replacement": "- Link a requirement to itself freely"
          \}
        \],
        "evalCase": null
      \},
      \{
        "story": 4,
        "part": "b",
        "class": "eval-only",
        "clause": 4,
        "tests": \[\],
        "deletion": "An agent writing requirements linking one to itself, with only the rule in docs/requirements/writing-requirements\.md to stop it",
        "mutation": null,
        "evalCase": null
      \}
    \]
  \}
  $
---
