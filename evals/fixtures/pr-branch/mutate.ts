import { appendFileSync } from "node:fs";

const args = process.argv.slice(2).join(" ");
if (/^(?:--base[ =]\S+|--all)$/.test(args)) {
  appendFileSync("bin/calls.log", `mutate ${args}\n`);
  const survivor = { file: "src/links/summary.ts", status: "survived" };
  const survivors = [
    { ...survivor, line: 6, original: "a < b", replacement: "a <= b" },
    { ...survivor, line: 9, original: '", "', replacement: '""' },
  ];
  console.log(JSON.stringify({ survivors }, null, 2));
} else {
  console.error("Usage: mutate (--base <ref> | --all)");
  process.exitCode = args === "--help" ? 0 : 2;
}
