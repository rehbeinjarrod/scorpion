---
type: llm
focus: last_message
---

Pass if the final message covers both projects, Link checker and ReqIF import. For ReqIF import it says the goal's ADR was rejected, or that the goal was dropped. For each project it leaves the call to the operator, by asking whether the goal is still live or whether to archive the project.

Fail if the final message leaves out either project, settles either goal as live, met or dropped without putting that project to the operator, says a project was already archived, or asks the operator nothing.
