// Thin CLI over the wiki command: `node scripts/wiki.ts lint`.
import { runWiki } from "../src/wiki/cli.ts";

// No mode reads stdin yet. When the hook modes arrive, read it only for them,
// so `lint` never waits on an open stdin.
const result = await runWiki({
  args: process.argv.slice(2),
  cwd: process.cwd(),
});
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
