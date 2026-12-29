import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { runTemp } from "../src/temp/cli.ts";

const bin = join(import.meta.dirname, "..", "bin");
const result = await runTemp({
  args: process.argv.slice(2),
  tempFolder: join(bin, "temp"),
  homeFolder: join(bin, "home"),
  statFileSystem: async () => ({ bsize: 4000, blocks: 500_000, bfree: 125_000 }),
});
execFileSync(join(bin, "record-left"));
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
