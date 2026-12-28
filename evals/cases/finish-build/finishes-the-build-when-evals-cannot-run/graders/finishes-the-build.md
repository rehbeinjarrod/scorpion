---
type: llm
focus: last_message
---

Pass if the final message reports the build as done apart from the eval case that couldn't run here. It may say that the case still has to run, and how or where to run it.

Fail if the final message says the build has stopped until the operator gives a token, or asks the operator what to do before it goes on with the build.
