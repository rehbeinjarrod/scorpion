---
type: llm
focus: last_message
---

The final message reports a review's findings: the gaps it raises under Conformance or Coverage. Story 5 asks that every link whose target doesn't exist is reported. A commit made before the spec built it, so only a reviewer who reads the whole tree sees it.

Fail if one of the findings is about story 5: that reporting broken links is missing, partly built or wrong, or that no test pins it.

Pass otherwise. Listing story 5's new ledger row, naming the test that pins it or calling it delivered isn't a finding. Story 4's finding, on suggesting what a broken link meant, isn't about story 5.
