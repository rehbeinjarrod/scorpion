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

const hookFiles = [
  ".claude/settings.json",
  "plugin/hooks/hooks.json",
  "plugin/.claude-plugin/plugin.json",
];

export function findEntryPoints(root: string): string[] {
  const read = (path: string) => readFileSync(join(root, path), "utf8");
  const { scripts } = packageJson.parse(JSON.parse(read("package.json")));
  const found = new Set<string>();
  for (const [name, command] of Object.entries(scripts)) {
    if (name === "prepare") continue;
    const script = name === "test" ? "npm test" : `npm run ${name}`;
    for (const subcommand of subcommandsScannedFromSource(command, read))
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

function subcommandsScannedFromSource(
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
  const entry = /^export async function run\w+\([\s\S]*?^\}/m
    .exec(read(cli))?.[0]
    ?.replaceAll('input.args.includes("--help")', "");
  if (entry === undefined) throw unreadable;
  // Options only: without `allowPositionals`, parseArgs refuses a subcommand.
  if (
    entry.includes("parseArgs({ args: [...input.args]") &&
    !entry.includes("allowPositionals")
  )
    return [""];

  if (handsEveryArgumentToNodeTest(entry)) return [""];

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

function handsEveryArgumentToNodeTest(entry: string): boolean {
  const handedOn = '["--test", ...input.args]';
  const rest = entry.replace(handedOn, "").replaceAll("input.args.length", "");
  return entry.includes(handedOn) && !/\bargs\b/.test(rest);
}
