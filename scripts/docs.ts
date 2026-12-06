// The docs command's CLI: `node scripts/docs.ts check`, run as
// `npm run docs -- check`.
import { runDocs } from "../src/docs/cli.ts";

const result = await runDocs({
  args: process.argv.slice(2),
  cwd: process.cwd(),
});
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
