---
type: report
agent: general-purpose
captured: 2026-11-16
tags: [import, reqif]
---

# ReqIF import

## Question

What does a tool need in order to import requirements from a ReqIF file?

## Findings

- A ReqIF file holds requirements, their attributes and the links between them as XML, so an importer maps each attribute to a property before it writes anything ([ReqIF import guide](https://reqs.example/guides/reqif-import)).
- Importers keep the ReqIF identifier on each requirement, so a second import updates it instead of adding a copy ([ReqIF import guide](https://reqs.example/guides/reqif-import)).

## Open questions

- Which attributes do real files use?
