---
name: review-ledger
description: Ledger review, re-reviewing a landed spec's story ledger against the diff from a base ref, rewriting the rows the diff moves, class changes included, checking and proving the ledger, and opening each row it leaves unpinned as an issue.
user-invocable: false
---

# Review a ledger

Re-review one landed spec's story ledger against what changed since a base ref, and hand back a ledger that holds, uncommitted. [The ledger's rules](references/ledger.md) say what a row holds and when a mutation is fair; read them before step 2.

It takes two things:

- **The landed spec**: its path, `docs/specs/<slug>.md`. Its ledger sits beside it, as `docs/specs/<slug>.ledger.json`.
- **The base**: a git ref, such as `origin/main`.

When either is missing, or the spec or its ledger isn't there, say which and stop.

## 1. Read

- **The spec**: the landed spec in full: its stories are what the rows pin.
- **The ledger at the base**: `git show <base>:docs/specs/<slug>.ledger.json`, or none when the base has no such file.
- **The ledger now**: the file in the working tree. The diff may already have changed it. Keep a copy, to put back if step 3 can't finish.
- **The diff**: from the merge base to `HEAD`, as `npm run specs -- touched` reads it: `git diff $(git merge-base <base> HEAD) HEAD`, and `git diff HEAD` too for work not yet committed.

Done when you have read all four.

## 2. Judge each row

Skip a row with `supersededBy`: a later spec owns its story, so it is never re-pinned.

For every other row, set the story against the diff and the code as it stands now:

- **Its tests**: does each named test still exist under that title, still run, and still fail when the behaviour goes? A renamed or moved test is renamed or moved in the row.
- **Its mutations**: does each `text` still appear exactly once in its `file`, and does the mutation still remove what `deletion` describes and no more? Rewrite one that the diff moved, so it stays fair.
- **Its class**: call the `classify-stories` skill with the Skill tool, giving it the landed spec and the diff, and take the row's class and clause from its entry for the story and part. When the diff lets a lower layer of the pyramid hold it, such as a new check or test that now holds a story only an agent's judgement held, the first clause that matches now decides, and the row changes class with it: name the tests that pin it, write its mutations and set `evalCase` as the new class needs. Never move a row up a layer because its tests are harder to write.
- **New stories**: a landed spec never changes, so there are none. A row whose story the spec lacks is a problem to report, never to delete.

Each change is a **row change**: the story and part, what changes (tests, mutations, class or `evalCase`), and its **reason**, quoting the part of the diff that caused it. A class change also gives the class before and after, and the clause that now decides. A row the diff doesn't move is unchanged: say nothing for it.

Done when every row that isn't superseded is unchanged or has its row change.

## 3. Apply and check

Write each row change into the ledger file, keeping every other row as it is and the rows ordered by story, then part. With no row change, write nothing. Then, either way, run:

```bash
npm run specs -- check
npm run specs -- pinned docs/specs/<slug>.ledger.json
```

Settle each finding they report for this ledger:

- **A check finding**, such as a test title that doesn't match: fix that row's facts from the code, never its class.
- **A mutation no named test catches** (`mutation-uncaught`): when it isn't fair, correct it. When it is fair, the row is **unpinned**: keep the mutation and the tests it should fail, for step 4.
- **A named test that catches nothing** (`test-catches-nothing`): add the fair mutation it catches, or drop the test from the row.
- **A named test that fails or doesn't run** (`test-fails`, `test-not-run`): name one that pins the story, or drop it.

A `test` or `enforcer` row left with no tests has `mutation` null, and is unpinned too: `specs pinned` skips it, so find it by reading the ledger. Run both commands again after each change, until `specs check` reports nothing for the ledger and `specs pinned` reports only unpinned rows. When `specs pinned` exits 2 it proved nothing: put the ledger back as step 1 read it, say what it printed, and stop.

Done when both commands report nothing for the ledger but its unpinned rows.

## 4. Open the unpinned rows

Open each unpinned row as its own issue, so it goes through the normal issue flow:

```bash
gh issue create --label ready-for-agent --title "Pin <spec title> story <n><part>" --body "$(cat <<'EOF'
<body>
EOF
)"
```

Write the body in this shape:

````markdown
## What to build

Found by ledger review against `<base>`. Story <n><part> of [<spec title>](<the spec issue's URL from the ledger's `issue`>), landed as `docs/specs/<slug>.md`, is unpinned: <the fair mutation no named test catches, or that no test pins it>.

Story: "<the story, quoted from the landed spec>"

## Acceptance criteria

- [ ] A deterministic test in `tests/` fails when the behaviour is removed, and is named in the row with the mutations it catches, so that `npm run specs -- pinned docs/specs/<slug>.ledger.json` reports nothing for story <n><part>
````

Before opening one, look for an open issue that already carries it: `gh issue list --state open --search "<spec title> story <n><part>" --json number,title`. Open none twice. Where there is no `gh`, list each issue you would open, with its title and body, and open nothing.

Done when every unpinned row has an issue, opened or already open.

## 5. Hand back

Leave the ledger in the working tree, uncommitted, and report:

- each row change, with its reason, and for a class change the class before and after and its clause; or that no row changed;
- what `specs check` and `specs pinned` reported last;
- each issue opened or already open, with its number and the row it carries;
- each superseded row skipped.

Then go back to the skill that called this one, if any.
