// The temp command's CLI: `node scripts/temp.ts sweep`, run as
// `npm run temp -- sweep`.
import { runTemp } from "../src/temp/cli.ts";

const result = await runTemp({ args: process.argv.slice(2) });
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
