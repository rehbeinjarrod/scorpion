import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { checkSteps, hookReadsStdin, runCheck } from "../src/check/cli.ts";

const args = process.argv.slice(2);
const readsStdin = hookReadsStdin(args);
const result = await runCheck({
  args,
  repoRoot: fileURLToPath(new URL("..", import.meta.url)),
  steps: checkSteps,
  ...(readsStdin ? { stdin: await text(process.stdin) } : {}),
});
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
