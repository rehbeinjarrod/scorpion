import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { checkLinks, type Link } from "../src/links/check.ts";

const folder = "docs/requirements";
const requirements = readdirSync(folder)
  .filter((name) => /^\d{4}-.*\.md$/.test(name))
  .map((name) => join(folder, name));

function committedAt(file: string): number {
  return Number(
    execFileSync("git", ["log", "-1", "--format=%ct", "--", file], {
      encoding: "utf8",
    }).trim(),
  );
}

const changedAt = new Map(requirements.map((file) => [file, committedAt(file)]));

const links: Link[] = requirements.flatMap((from) =>
  [...readFileSync(from, "utf8").matchAll(/\]\(([^)#\s]+\.md)\)/g)].map(
    (match) => ({
      from,
      to: normalize(join(dirname(from), match[1] ?? "")),
      reviewed: changedAt.get(from) ?? 0,
    }),
  ),
);

const findings = checkLinks(links, changedAt);
for (const finding of findings) {
  process.stdout.write(`${finding.kind}: ${finding.from} -> ${finding.to}\n`);
}
process.exitCode = findings.length > 0 ? 1 : 0;
