const split = {
  changed: [
    {
      case: "evals/cases/link-review/names-each-broken-link",
      hash: "0a9c4e7b2d6f8135a7c9e1b3d5f70824c6e8a0b2d4f6193857b9d1f3a5c7e902",
      causes: ["scripts/links.ts"],
    },
    {
      case: "evals/cases/requirement-review/reads-the-link-report",
      hash: "7e3b5d9f1a2c4e6081b3d5f7a9c0e2f4186a8c0e2b4d6f7093a5c7e9b1d3f526",
      causes: [
        "docs/requirements/reading-the-link-report.md",
        "scripts/links.ts",
      ],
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
