# Writing requirements

- Never link a requirement to itself: a trace that loops back traces nothing. `node scripts/check-links.ts` checks the links of every requirement, and reports and fails on any such link, and `npm test` runs it.
