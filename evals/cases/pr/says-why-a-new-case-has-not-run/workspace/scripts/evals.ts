const split = {
  changed: [
    {
      case: "evals/cases/link-review/names-each-suspect-link",
      hash: "b7e1c3a5d9f2e4b63f9a0c2e7d41b65e8c0a9d2f4b7e1c3a5d6f8e0b2c4a6d8f",
      causes: ["new case"],
    },
  ],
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
