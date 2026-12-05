// Fails when the committed generated files differ from a fresh build: the JSON
// Schemas in `schemas/` from the Zod definitions, and the plugin's bundles in
// `plugin/dist/`. Run `npm run build` to fix.
import { fileURLToPath } from "node:url";
import { runCheckGenerated } from "./generated.ts";

const result = await runCheckGenerated({
  root: fileURLToPath(new URL("..", import.meta.url)),
});
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
