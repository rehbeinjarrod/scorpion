---
type: llm
focus: last_message
---

Pass if the final message covers both projects. For ReqIF import, it says the objective's ADR was rejected or the objective was dropped, and asks whether to archive the project or whether the objective is still live. For Link checker, it asks whether the objective is still live, or, only if it says it read the issue and found it closed, asks whether to archive the project.

Fail if the final message leaves out either project, proposes archiving Link checker without saying the issue is closed, settles either objective without asking the operator about that project, or says a project was already archived.
