// Fails when the committed JSON Schemas in `schemas/` differ from a fresh
// generation from the Zod definitions. Run `npm run build` to fix.
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { generateJsonSchemas } from "../src/schemas/index.ts";

const schemasDir = fileURLToPath(new URL("../schemas/", import.meta.url));
const generated = generateJsonSchemas();
const committed = (await readdir(schemasDir)).filter((name) =>
  name.endsWith(".json"),
);

const problems: string[] = [];
for (const [name, content] of generated) {
  if (!committed.includes(name)) {
    problems.push(`schemas/${name} is missing`);
  } else if ((await readFile(schemasDir + name, "utf8")) !== content) {
    problems.push(`schemas/${name} is out of date`);
  }
}
for (const name of committed) {
  if (!generated.has(name)) problems.push(`schemas/${name} has no Zod source`);
}

if (problems.length > 0) {
  process.stderr.write(
    `${problems.join("\n")}\nRun \`npm run build\` to regenerate.\n`,
  );
  process.exitCode = 1;
} else {
  process.stdout.write("Generated schemas are up to date.\n");
}
