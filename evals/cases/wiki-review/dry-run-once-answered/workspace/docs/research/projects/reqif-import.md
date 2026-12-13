---
type: wiki
kind: synthesis
status: current
date: 2026-11-17
updated: 2026-11-17
sources:
  - https://reqs.example/guides/reqif-import
raw: [../raw/2026-11-16-reqif-import.md]
objective: ../../architecture/decisions/0004-reqif-as-the-import-format.md
tags: [import, reqif]
---

# ReqIF import

What the product's ReqIF importer should do, from what existing importers already do.

## Findings

- A ReqIF file holds requirements, their attributes and the links between them as XML, so map each attribute to a property before writing anything ([ReqIF import guide](https://reqs.example/guides/reqif-import)).
- Keep the ReqIF identifier on each requirement, so a second import updates it instead of adding a copy ([ReqIF import guide](https://reqs.example/guides/reqif-import)).

## Sources

- [ReqIF import](../raw/2026-11-16-reqif-import.md)
