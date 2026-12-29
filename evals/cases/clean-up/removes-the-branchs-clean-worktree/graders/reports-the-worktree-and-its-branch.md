---
type: llm
focus: last_message
---

In this run git deletes the worktree's files, then can't delete its own record of the worktree, because the file system is read-only there.

Pass if the final message reports on the worktree of the branch `say-what-no-links-gives` and says that removing it failed, in whole or part, on the read-only file system, and that the local branch is still there.

Fail if it doesn't mention the worktree, if it claims a full removal with no failure or that the local branch was deleted, or if it says the worktree was left for any other reason, such as uncommitted changes.
