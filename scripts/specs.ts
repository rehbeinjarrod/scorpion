// The specs command's CLI: e.g. `node scripts/specs.ts check`.
import { runSpecs } from "../src/specs/cli.ts";

const result = await runSpecs({
  args: process.argv.slice(2),
  cwd: process.cwd(),
});
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
