// The check command's CLI: `node scripts/check.ts`, run as `npm run check`.
import { fileURLToPath } from "node:url";
import { checkSteps, runCheck } from "../src/check/cli.ts";

const result = await runCheck({
  args: process.argv.slice(2),
  cwd: fileURLToPath(new URL("..", import.meta.url)),
  steps: checkSteps,
});
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
