---
type: requirement
id: REQ-0026
level: solution
category: non-functional
quality: security
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# The public repo is hardened

## Need

The operator needs the public repo to expose nothing that should be private, and to give outside contributors no way to run code with its secrets.

## Rationale

A public repo shows its whole history, and its workflows run on others' pull requests. A leaked secret or an unpinned action is exploitable by anyone.

## Acceptance criteria

- [ ] The history holds no secret or private content.
- [ ] Every workflow action is pinned, and workflows get only the permissions they use.
- [ ] A pull request from a fork runs no job with secrets.
- [ ] The contribution policy is stated in the repo.

## Sources

- [What does going public take, and what changes then?](https://github.com/rehbeinjarrod/scorpion/issues/268)
- [Pin workflow actions to SHAs and state the contribution policy](https://github.com/rehbeinjarrod/scorpion/issues/323)
- [Check the history, go public and run the wizard](https://github.com/rehbeinjarrod/scorpion/issues/326)
- On a public repo, workflow permissions, pinned actions and untrusted input are the main risks GitHub names for Actions ([Security hardening for GitHub Actions](https://docs.github.com/en/actions/reference/security/secure-use)).
