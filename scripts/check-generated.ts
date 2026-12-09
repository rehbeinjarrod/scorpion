import { fileURLToPath } from "node:url";
import { runCheckGenerated } from "./generated.ts";

const result = await runCheckGenerated({
  repoRoot: fileURLToPath(new URL("..", import.meta.url)),
});
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
