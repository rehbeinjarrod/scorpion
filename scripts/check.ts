// The check command's CLI: `node scripts/check.ts`, run as `npm run check`.
// For `hook push` it also reads stdin.
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { checkSteps, runCheck } from "../src/check/cli.ts";

const args = process.argv.slice(2);
const readsStdin = args[0] === "hook" && args[1] === "push";
const result = await runCheck({
  args,
  cwd: fileURLToPath(new URL("..", import.meta.url)),
  steps: checkSteps,
  ...(readsStdin ? { stdin: await text(process.stdin) } : {}),
});
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
