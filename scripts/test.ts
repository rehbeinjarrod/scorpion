import { runTestRun } from "../src/test-run/cli.ts";

const result = await runTestRun({
  args: process.argv.slice(2),
  cwd: process.cwd(),
});
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
