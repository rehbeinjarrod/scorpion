import { existsSync, globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as z from "zod";

const packageJson = z.object({ scripts: z.record(z.string(), z.string()) });

const hooksJson = z.object({
  hooks: z.record(
    z.string(),
    z.array(
      z.object({
        hooks: z.array(
          z.object({ type: z.literal("command"), command: z.string() }),
        ),
      }),
    ),
  ),
});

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
  for (const file of [".claude/settings.json", "plugin/hooks/hooks.json"]) {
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
 * argument with. Throws on a script that reads arguments some other way, so
 * that a new style can't hide a subcommand.
 */
function subcommandsOf(
  command: string,
  read: (path: string) => string,
): string[] {
  const script = /^node (scripts\/[\w-]+\.ts)$/.exec(command)?.[1];
  if (script === undefined) return [""];
  const scriptSource = read(script);
  const cli = /"\.\.\/(src\/[\w-]+\/cli\.ts)"/.exec(scriptSource)?.[1];
  if (cli === undefined) {
    if (!scriptSource.includes("process.argv")) return [""];
    throw new Error(`${script} reads its arguments, but runs no src/*/cli.ts`);
  }
  const entry = /^export async function run\w+\([\s\S]*?^\}/m.exec(
    read(cli),
  )?.[0];
  if (entry === undefined) throw new Error(`${cli} has no entry function`);
  const named = /const \[(\w+)[^\]]*\] = input\.args;/.exec(entry)?.[1];
  const first =
    named ?? (entry.includes("input.args[0]") ? "input.args[0]" : undefined);
  // It names no first argument, so it takes options only.
  if (first === undefined) return [""];
  const subcommands = new Set<string>();
  for (const [, literal = ""] of entry
    .replaceAll(first, "FIRST")
    .matchAll(/(?:\bcase|FIRST [!=]==) "([^"]+)"/g))
    subcommands.add(literal);
  if (subcommands.size === 0)
    throw new Error(`Can't read the subcommands in ${cli}`);
  if (entry.includes(`${first} === undefined`)) subcommands.add("");
  return [...subcommands];
}
