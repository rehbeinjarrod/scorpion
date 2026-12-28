import { appendFileSync } from "node:fs";

appendFileSync("bin/calls.log", `specs ${process.argv.slice(2).join(" ")}\n`);
await import("../scripts/specs.ts");
