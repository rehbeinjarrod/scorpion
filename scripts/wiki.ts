import { relative, resolve } from "node:path";
import { text } from "node:stream/consumers";
import { parseArgs } from "node:util";
import {
  defaultWikiPath,
  hasWiki,
  noWikiHookOutput,
} from "../src/wiki/presence.ts";

const args = process.argv.slice(2);
const cwd = process.cwd();
const readsHookStdin = args[0] === "hook" && !args.includes("--help");
const readsStdin =
  readsHookStdin || (args[0] === "copies" && !args.includes("--help"));
const stdin = readsStdin ? await text(process.stdin) : undefined;

async function exitWithoutTheLibraryWhenThereIsNoWiki(
  hookArgs: string[],
  cwd: string,
): Promise<void> {
  const { values, positionals } = parseArgs({
    args: hookArgs,
    allowPositionals: true,
    strict: false,
    options: { wiki: { type: "string" } },
  });
  const wiki = typeof values.wiki === "string" ? values.wiki : defaultWikiPath;
  const dir = resolve(cwd, wiki);
  if (await hasWiki(dir)) return;
  const output = noWikiHookOutput(positionals[0], relative(cwd, dir));
  process.stdout.write(`${JSON.stringify(output)}\n`);
  process.exit(0);
}

if (readsHookStdin)
  await exitWithoutTheLibraryWhenThereIsNoWiki(args.slice(1), cwd);

const { runWiki } = await import("../src/wiki/cli.ts");
const result = await runWiki(
  stdin === undefined ? { args, cwd } : { args, cwd, stdin },
);
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
