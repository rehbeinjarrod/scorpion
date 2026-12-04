// The wiki command's CLI: `node scripts/wiki.ts lint`. For the hook modes it
// also reads stdin, and answers without loading the library when there is no
// wiki.

import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  defaultWikiPath,
  hasWiki,
  noWikiHookOutput,
} from "../src/wiki/presence.ts";

const args = process.argv.slice(2);
const cwd = process.cwd();

// Only the hook modes read stdin, so `lint` never waits on an open stdin.
let stdin: string | undefined;
if (args[0] === "hook") {
  stdin = await readStdin();
  // With no wiki, answer before loading the library: a fresh clone or
  // worktree may not have its dependencies installed.
  const { values, positionals } = parseArgs({
    args: args.slice(1),
    allowPositionals: true,
    strict: false,
    options: { wiki: { type: "string" } },
  });
  const wiki = typeof values.wiki === "string" ? values.wiki : defaultWikiPath;
  const dir = resolve(cwd, wiki);
  if (!(await hasWiki(dir))) {
    const output = noWikiHookOutput(positionals[0], relative(cwd, dir));
    process.stdout.write(`${JSON.stringify(output)}\n`);
    process.exit(0);
  }
}

const { runWiki } = await import("../src/wiki/cli.ts");
const result = await runWiki(
  stdin === undefined ? { args, cwd } : { args, cwd, stdin },
);
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}
