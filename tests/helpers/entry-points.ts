import { existsSync, globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as z from "zod";

const packageJson = z.object({ scripts: z.record(z.string(), z.string()) });

const hooksJson = z.object({
  hooks: z
    .record(
      z.string(),
      z.array(
        z.object({
          hooks: z.array(
            z.object({ type: z.literal("command"), command: z.string() }),
          ),
        }),
      ),
    )
    .default({}),
});

/** The files that can define a Claude Code hook. */
const hookFiles = [
  ".claude/settings.json",
  "plugin/hooks/hooks.json",
  "plugin/.claude-plugin/plugin.json",
];

/**
 * Every entry point of the repo at `root`, sorted, read from the files that
 * define them:
 *
 * - an npm script but `prepare`, as `npm run <name>`, or `npm test`; one with
 *   subcommands counts through them, as `npm run <name> -- <subcommand>`, and
 *   as itself only when it also runs without one;
 * - a Claude Code hook, as `<file> <event> <command>`, less what only moves to
 *   the repo root or softens the exit code; a command that several matchers of
 *   one event run counts once;
 * - a git hook, as its path;
 * - a skill, as its `SKILL.md`'s path.
 */
export function findEntryPoints(root: string): string[] {
  const read = (path: string) => readFileSync(join(root, path), "utf8");
  const { scripts } = packageJson.parse(JSON.parse(read("package.json")));
  const found = new Set<string>();
  for (const [name, command] of Object.entries(scripts)) {
    if (name === "prepare") continue;
    const script = name === "test" ? "npm test" : `npm run ${name}`;
    for (const subcommand of subcommandsOf(command, read))
      found.add(subcommand === "" ? script : `${script} -- ${subcommand}`);
  }
  for (const file of hookFiles) {
    if (!existsSync(join(root, file))) continue;
    const { hooks } = hooksJson.parse(JSON.parse(read(file)));
    for (const [event, matchers] of Object.entries(hooks)) {
      for (const { command } of matchers.flatMap((matcher) => matcher.hooks))
        found.add(`${file} ${event} ${bareCommand(command)}`);
    }
  }
  for (const path of globSync(
    [".githooks/*", ".claude/skills/*/SKILL.md", "plugin/skills/*/SKILL.md"],
    { cwd: root },
  ))
    found.add(path);
  return [...found].sort();
}

function bareCommand(command: string): string {
  return command
    .replace(/^cd "\$CLAUDE_PROJECT_DIR" && /, "")
    .replace(/ \|\| exit 1$/, "");
}

/**
 * The subcommands of an npm script, with "" for running it without one. They
 * are what the entry function in `src/<command>/cli.ts` compares its first
 * argument with. Throws when the function uses its arguments in any way this
 * doesn't read, so that a new style can't hide a subcommand.
 */
function subcommandsOf(
  command: string,
  read: (path: string) => string,
): string[] {
  const script = /\bscripts\/[\w-]+\.ts\b/.exec(command)?.[0];
  if (script === undefined) return [""];
  const scriptSource = read(script);
  const cli = /"\.\.\/(src\/[\w-]+\/cli\.ts)"/.exec(scriptSource)?.[1];
  if (cli === undefined) {
    if (!scriptSource.includes("process.argv")) return [""];
    throw new Error(`${script} reads its arguments, but runs no src/*/cli.ts`);
  }
  const unreadable = new Error(`Can't read the subcommands in ${cli}`);
  const entry = /^export async function run\w+\([\s\S]*?^\}/m.exec(
    read(cli),
  )?.[0];
  if (entry === undefined) throw unreadable;
  // Options only: without `allowPositionals`, parseArgs refuses a subcommand.
  if (
    entry.includes("parseArgs({ args: [...input.args]") &&
    !entry.includes("allowPositionals")
  )
    return [""];

  const name = /const \[(\w+)[^\]]*\] = input\.args;/.exec(entry)?.[1];
  const marked =
    name === undefined
      ? entry.replaceAll("input.args[0]", "FIRST")
      : entry
          .replace(/const \[\w+[^\]]*\] = input\.args;/, "")
          .replace(new RegExp(`\\b${name}\\b`, "g"), "FIRST");
  const subcommands = new Set<string>();
  const rest = marked
    .replace(/(?:\bcase|FIRST [!=]==) "([^"]+)"/g, (_, subcommand: string) => {
      subcommands.add(subcommand);
      return "";
    })
    .replace(/FIRST === undefined/g, () => {
      subcommands.add("");
      return "";
    })
    .replaceAll("switch (FIRST)", "")
    .replaceAll("input.args.length", "");
  if (
    subcommands.size === 0 ||
    /FIRST|\bargs\b.*= input|input\.args/.test(rest)
  )
    throw unreadable;
  return [...subcommands];
}
