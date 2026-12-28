import { appendFileSync } from "node:fs";

const args = process.argv.slice(2).join(" ");
if (args === "--base origin/main") {
  appendFileSync("bin/calls.log", `mutate ${args}\n`);
  const survivor = {
    file: "src/links/report.ts",
    line: 4,
    status: "survived",
    original: "findings.length === 1",
    replacement: "false",
  };
  console.log(JSON.stringify({ survivors: [survivor] }, null, 2));
} else {
  console.error("Usage: mutate --base origin/main");
  process.exitCode = 2;
}
