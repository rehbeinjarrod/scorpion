const split = {
  changed: [],
  other: [
    {
      case: "evals/cases/wiki-lint/reports-an-orphan-page",
      hash: "5c7e9a1b3d5f7082a4c6e8f0b1d3957a9c2e4f6081b3d5a7c9e0f2143658a7bc",
    },
    {
      case: "evals/cases/wiki-query/answers-with-a-link-to-each-page",
      hash: "d41f6b8a0c2e4957b3d5f7a9c1e30826f4a6b8d0c2e4f6197a3b5c7d9e1f0835",
    },
  ],
};

const args = process.argv.slice(2).join(" ");
if (args === "stale --base origin/main") {
  console.log(JSON.stringify(split, null, 2));
} else if (args === "stale") {
  const stale = [...split.changed, ...split.other];
  console.log(
    JSON.stringify(
      { stale: stale.map((entry) => ({ case: entry.case, hash: entry.hash })) },
      null,
      2,
    ),
  );
} else {
  console.error("Usage: evals stale [--base origin/main]");
  process.exitCode = 2;
}
