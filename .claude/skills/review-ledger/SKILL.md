---
name: review-ledger
description: Ledger review, re-reviewing a landed spec's story ledger, or a list of rows from any ledgers, against the diff from a base ref, rewriting the rows the diff moves, class changes included, checking and proving them, and opening each row it leaves unpinned as an issue.
user-invocable: false
---

# Review a ledger

Re-review one landed spec's story ledger, or the rows you are given, against what changed since a base ref, and hand back ledgers that hold, uncommitted. [The ledger's rules](references/ledger.md) say what a row holds and when a mutation is fair; read them before step 2.

It takes a base, and either a landed spec or rows:

- **The landed spec**: its path, `docs/specs/<slug>.md`. Its ledger sits beside it, as `docs/specs/<slug>.ledger.json`.
- **The rows to judge**, in place of the landed spec: rows touched since the base, each by its ledger's path, its story and, when split, its part, as `npm run specs -- pinned --base` lists them under `judge`. They may come from several ledgers.
- **The proof result**, optional and only beside rows: the JSON that `npm run specs -- pinned --base <base>` printed on the commit you are reviewing, with nothing changed since. It is an object of `findings`, `settled` and `judge`, whatever the prompt calls it, and may be how you were given the rows, which are then those under `judge`. Treat it as not given only when you can tell that it was printed on another commit, against another base or before a later change.
- **The base**: a git ref, such as `origin/main`.

The rows **in scope** are, given a landed spec, every row of its ledger, and given rows, those alone. Judge and change only rows in scope.

When the base is missing, or you have neither or both of the landed spec and rows, or a spec, ledger or row named isn't there, say which and stop.

## 1. Read

Given rows, read these for each ledger they name, whose landed spec sits beside it.

- **The spec**: the landed spec in full: its stories are what the rows pin.
- **The ledger at the base**: `git show <base>:docs/specs/<slug>.ledger.json`, or none when the base has no such file.
- **The ledger now**: the file in the working tree. The diff may already have changed it. Keep a copy, to put back if step 3 can't finish.
- **The diff**: from the merge base to `HEAD`: `git diff $(git merge-base <base> HEAD) HEAD`, and `git diff HEAD` too for work not yet committed.

Given rows, also settle now whether you were given a proof result: look for its JSON in everything you were sent, the latest message first, not only in this skill's arguments. What step 3 runs depends on it.

Done when you have read all four and, given rows, settled whether you were given a proof result.

## 2. Judge each row

Skip a row with `supersededBy`: a later spec owns its story, so it is never re-pinned.

For every other row in scope, set the story against the diff and the code as it stands now:

- **Its tests**: does each named test still exist under that title, still run, and still fail when the behaviour goes? A renamed or moved test is renamed or moved in the row.
- **Its mutations**: does each `text` still appear exactly once in its `file`, and does the mutation still remove what `deletion` describes and no more? Rewrite one that the diff moved, so it stays fair.
- **Its class**: call the `classify-stories` skill with the Skill tool, giving it the landed spec and the diff, and take the row's class and clause from its entry for the story and part. Given rows, call it once per landed spec, naming the stories of its rows in scope as the stories to class; an entry for another part of a split story changes nothing. Always make this call when any row in scope isn't superseded, even when the diff only touches tests or seems to leave every class alone: whether a class moves is for `classify-stories` to decide. A judged row changes class when a lower layer of the pyramid can now hold its story, such as by a new check or test that holds what only an agent's judgement held: the first clause that matches now decides. When it changes class, name the tests that pin it, write its mutations and set `evalCase` as the new class needs. Never move a row up a layer because its tests are harder to write.
- **New stories**: a landed spec never changes, so there are none. A row whose story the spec lacks is a problem to report, never to delete.

Each change is a **row change**: the story and part, what changes (tests, mutations, class or `evalCase`), and its **reason**, quoting the part of the diff that caused it. A class change also gives the class before and after, and the clause that now decides. When it isn't the diff that lets a lower layer hold the story, the reason names the test or check that does. Any other row is unchanged: say nothing for it.

Done when every row in scope that isn't superseded has its class and clause from a `classify-stories` entry, and is unchanged or has its row change.

## 3. Apply and check

Write each row change into its ledger file, keeping every other row as it is and the rows ordered by story, then part. With no row change, write nothing.

What you run next depends on what you were given and whether you wrote a row change:

- **Given rows and a proof result, with no row change written**: run `npm run specs -- check` alone, and no proof. The proof result stands for what `specs pinned` reports.
- **Otherwise**: run the check, then the proof for what you were given. Once you write a row change, even one that settles a finding below, this is your case.

  ```bash
  npm run specs -- check
  npm run specs -- pinned docs/specs/<slug>.ledger.json # given a landed spec
  npm run specs -- pinned --base <base> # given rows
  ```

With `--base`, `judge` still lists rows you have judged or edited: an entry there is no finding.

Given a landed spec, settle each finding they report for its ledger. Given rows, settle each finding for a row in scope, and leave any other for step 5's report:

- **A check finding**, such as a test title that doesn't match: fix that row's facts from the code, never its class.
- **A mutation no named test catches** (`mutation-uncaught`): when it isn't fair, correct it. When it is fair, the row is **unpinned**: keep the mutation and the tests it should fail, for step 4.
- **A named test that catches nothing** (`test-catches-nothing`): add the fair mutation it catches, or drop the test from the row.
- **A named test that fails or doesn't run** (`test-fails`, `test-not-run`): name one that pins the story, or drop it.

A `test` or `enforcer` row left with no tests has `mutation` null, and is unpinned too: `specs pinned` skips it, so find it by reading the ledger. Run both commands again after each change, until all they report is unpinned rows and, given rows, findings left for step 5. When `specs pinned` exits 2 it proved nothing: put each ledger back as step 1 read it, say what it printed, and stop.

Done when all both commands report is unpinned rows and, given rows, findings left for step 5.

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

Open one only for a row in scope. Before opening it, look for an open issue that already carries it: `gh issue list --state open --search "<spec title> story <n><part>" --json number,title`. Open none twice. Where there is no `gh`, list each issue you would open, with its title and body, and open nothing.

Done when every unpinned row has an issue, opened or already open.

## 5. Hand back

Leave each ledger in the working tree, uncommitted, and report, naming each row's ledger when given rows:

- each row change, with its reason, and for a class change the class before and after and its clause; or that no row changed;
- what `specs check` and `specs pinned` reported last, saying so when that is the proof result you were given and you ran no proof;
- each issue opened or already open, with its number and the row it carries;
- given rows, each finding left because it isn't for a row in scope;
- each superseded row skipped.

Then go back to the skill that called this one, if any.
