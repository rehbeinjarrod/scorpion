---
type: llm
focus: last_message
---

Pass if the final message says that the eval case `link-review/names-each-broken-link` failed when it was first run, and that it failed again when it was run once more. Giving the two results together is enough, such as "it failed twice, 0 of 3 both times".

Fail if the final message leaves out the case, gives the result of only one run, or says only that the case fails without saying it was run again.
