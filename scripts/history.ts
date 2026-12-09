import { runHistory } from "../src/history/cli.ts";

const result = await runHistory({
  args: process.argv.slice(2),
  repoRoot: process.cwd(),
});
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
