---
type: adr
status: proposed
date: 2026-12-01
decision-makers: [Operator]
spec: "https://github.com/rehbeinjarrod/scorpion/issues/12"
tags: [adr, links]
---

# A link stores its parent's fingerprint

## Context and problem statement

A link is suspect once its parent changed after the link was last reviewed. The checker needs to tell that a parent changed, in any clone and with no history to hand.

## Considered options

- A fingerprint of the parent, stored in the link
- The date of the parent's last commit, rejected because a rebase or a shallow clone changes it

## Decision outcome

Chosen option: a fingerprint. Each link stores the SHA-256 hash of its parent's whole file, taken when the link was last reviewed. The link is suspect while that hash differs from the parent's current one.

### Consequences

- Good, because the check needs only the files.
- Bad, because changing what the fingerprint covers makes every stored one wrong, so each link has to be reviewed again.
