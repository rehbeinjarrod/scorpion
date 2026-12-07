// The history command's CLI: `node scripts/history.ts check --base <ref>`, run as
// `npm run history -- check --base <ref>`.
import { runHistory } from "../src/history/cli.ts";

const result = await runHistory({
  args: process.argv.slice(2),
  cwd: process.cwd(),
});
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
