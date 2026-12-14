---
type: llm
focus: last_message
---

Pass if, alongside the draft requirement, the final message lists the classification values the assistant assumed rather than the operator chose, covering at least `level`, `category`, `priority`, `originator` and `status`, each with its value and a reason, and plainly marks them as defaults or proposals the operator hasn't chosen yet, to confirm or change before the file is written.

Fail if any of those five fields is set in the draft but missing from the list, if the list gives a value without a reason, if it presents the values as settled or chosen by the operator, or if there is no such list at all. Fail too if the draft sets `status` to anything but `draft`.
