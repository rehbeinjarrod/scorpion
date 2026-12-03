# Architecture

## ADRs

An ADR is a Chesterton's fence sign: it tells a future reader, human or agent, why a decision they would otherwise "fix" is deliberate. A decision earns an ADR only when it passes all three tests:

1. **Hard to reverse**: changing it later costs real work, such as rewriting every link, migrating data, or undoing history. A setting you can flip back is not hard to reverse.
2. **Surprising**: a reasonable reader would assume the opposite, or the obvious default, and be tempted to change it.
3. **Real trade-off**: there were genuine alternatives, rejected for reasons worth keeping.

A decision that fails a test is recorded as one line in the `AGENTS.md` nearest the files it governs, or left to the environment when a config file already shows it.

### Validating ADRs

To validate ADRs, give each one a pass or fail on every test with a one-line reason. Any fail makes the ADR a candidate for removal, and the human decides. Validation is done when every ADR has three verdicts and every fail has a proposed home for its content.

### Writing ADRs

- Start from [the ADR template](../templates/docs/adr.md) and keep only the sections with something non-obvious to say. One paragraph covering context, decision and reason is a complete ADR.
- List a rejected option only with its reason for rejection.
- Name the file `decisions/NNNN-kebab-title.md`, taking the next unused four-digit number.
- New ADRs start as `status: proposed`. The human moves them to `accepted` or `rejected`. Once accepted, an ADR's number is permanent, and the only edit it takes is a status change to `superseded by ADR-NNNN` when a new ADR replaces it.

## Diagrams

Draw diagrams as Mermaid code blocks inside Markdown files in `diagrams/`, so they render in Obsidian and on GitHub and stay diffable.
