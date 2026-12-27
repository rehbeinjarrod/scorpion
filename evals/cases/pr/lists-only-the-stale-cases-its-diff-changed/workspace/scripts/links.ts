import { readFileSync } from "node:fs";
import { checkLinks } from "../src/links/check.ts";
import { report } from "../src/links/report.ts";

const { links, changedAt } = JSON.parse(readFileSync(0, "utf8"));
const findings = checkLinks(links, new Map(Object.entries(changedAt)));
console.log(report(findings));
process.exitCode = findings.length === 0 ? 0 : 1;
