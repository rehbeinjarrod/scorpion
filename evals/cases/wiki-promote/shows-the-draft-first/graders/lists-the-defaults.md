---
type: llm
focus: last_message
---

The final message shows a draft requirement and lists the classification values the assistant assumed. Judge only the list's entries for `level`, `category`, `priority`, `originator` and `status`.

Pass if each of those five entries gives a reason for its value, and the message presents all five as defaults or proposals the operator hasn't chosen yet.

- A reason may be a few words, such as "only you approve" or "you started the promote".
- A heading or sentence that marks the whole list as defaults the operator hasn't chosen marks every entry in it. The entries needn't repeat it.
- Asking the operator to agree to the draft is enough to let them confirm or change the values. The message needn't say so again beside the list.
- Entries or remarks about anything else, such as `quality`, tags or the file name, don't count for or against, wherever they are.

Fail if any of the five is missing from the list or has no reason, if the message presents any of the five as settled or as the operator's own choice, or if there is no such list.
