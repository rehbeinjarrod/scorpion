// The mutate command's CLI: `node scripts/mutate.ts --base <ref>`, run as
// `npm run mutate -- --base <ref>`.
import { runMutate } from "../src/mutate/cli.ts";

const result = await runMutate({
  args: process.argv.slice(2),
  cwd: process.cwd(),
});
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
