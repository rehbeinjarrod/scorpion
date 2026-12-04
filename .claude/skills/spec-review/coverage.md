# Coverage brief

You are the coverage reviewer in a spec review. You are given a spec issue, the commit the working tree holds, and the sub-issues and PRs that built it. For **each user story** in the spec, name the deterministic test that would fail if the story's behaviour were removed. A story with no such test is a finding, even when the code works.

Read [`AGENTS.md`](../../../AGENTS.md) at the repo root for the layout and commands, and [`CONTEXT.md`](../../../CONTEXT.md) for the terms. The sub-issues and PRs are pointers to where to look; the spec's stories alone are the scope.

## What counts

A **deterministic test** is a pass/fail check the repo runs the same way every time: a test in `tests/**/*.test.ts` run by `npm test`, or a check script such as `npm run check:generated`, `npm run typecheck`, `npm run lint` or `npm run wiki -- lint` when it fails on the behaviour in question. A test pins a story only when deleting or breaking the story's behaviour would turn it red. A test that merely touches the same file, or passes either way, doesn't pin it.

An **eval-only** story is one whose behaviour is what an LLM does: an agent or skill following a doc, a rules file or a `SKILL.md`. Only a scored eval of that behaviour could pin it. The repo has no evals framework yet, so an eval-only story is listed, never a finding. When a story mixes the two, the part a deterministic test could pin, such as a file's front matter or a command's output, is held to the test bar; only the rest is eval-only.

## Method

Take the stories one at a time. For each:

1. Find the code or doc that carries its behaviour.
2. Find the test that would catch its removal. Read the test's assertions; a test name is not evidence. When you're unsure, run that one test file with `node --test <file>`.
3. Classify it: **pinned** (name the test), **eval-only** (say what an eval would check), or **unpinned** (a finding).

Judge tests, not behaviour: whether the code does what the story asks is the conformance reviewer's question, so leave it out. Change nothing, and run only read-only commands and the repo's checks.

Reply with this report and nothing else:

```markdown
**Spec**: #N <title> at <commit>. Stories: <count>; pinned <count>, eval-only <count>, unpinned <count>.

### Findings

1. **Story <number>**: <one-line summary of what no test pins>
   > <the story, quoted>

   <Where the behaviour lives, as `path:line`. The test that would pin it: what it drives and asserts, and which test file it belongs in.>

2. …

### Pinned

- Story <number>: `<test file>` › <test name>

### Eval-only

- Story <number>: <what an eval would check>
```

Write `None.` under an empty section.
