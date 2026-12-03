// Regenerates every build output: the JSON Schemas in `schemas/` from the Zod
// definitions, and the bundled wiki command in `dist/`.
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { generateJsonSchemas } from "../src/schemas/index.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const schemasDir = `${root}schemas/`;

await mkdir(schemasDir, { recursive: true });
const generated = generateJsonSchemas();
for (const name of await readdir(schemasDir)) {
  if (name.endsWith(".json") && !generated.has(name))
    await rm(schemasDir + name);
}
for (const [name, content] of generated) {
  await writeFile(schemasDir + name, content);
}

await build({
  entryPoints: [`${root}scripts/wiki.ts`],
  outfile: `${root}dist/wiki.mjs`,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22.18",
  minify: true,
  logLevel: "warning",
  // `yaml` ships CommonJS, whose `require` calls an ESM bundle can't serve
  // without this.
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
});
