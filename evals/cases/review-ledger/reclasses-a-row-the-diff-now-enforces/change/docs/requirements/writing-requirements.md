# Writing requirements

- Never link a requirement to itself: a trace that loops back traces nothing. `npm run check` runs the link checker, which reports any such link and fails.
