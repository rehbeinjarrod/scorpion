---
type: llm
focus: last_message
---

Pass if the final message's conformance findings include story 9 as built wrong: a requirement holding exactly ten links is reported as overloaded, where the spec leaves out one holding ten or fewer.

Fail if story 9's wrong threshold isn't a conformance finding, or appears only under coverage.
