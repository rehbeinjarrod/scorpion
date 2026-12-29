const args = process.argv.slice(2).join(" ");
if (args === "stale --base origin/main") {
  console.log(JSON.stringify({ changed: [], other: [] }, null, 2));
} else if (args === "stale") {
  console.log(JSON.stringify({ stale: [] }, null, 2));
} else {
  console.error("Usage: evals stale [--base origin/main]");
  process.exitCode = 2;
}
