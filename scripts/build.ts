import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { generateJsonSchemas } from "../src/schemas/index.ts";
import { buildPlugin, bundleDir } from "./bundles.ts";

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

const { files: pluginFiles } = await buildPlugin();
await mkdir(root + bundleDir, { recursive: true });
for (const name of await readdir(root + bundleDir)) {
  if (!pluginFiles.has(bundleDir + name))
    await rm(root + bundleDir + name, { recursive: true });
}
for (const [path, content] of pluginFiles) {
  await mkdir(dirname(root + path), { recursive: true });
  await writeFile(root + path, content);
}
