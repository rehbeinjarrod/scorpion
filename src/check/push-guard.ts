import { simpleCommands } from "./shell-words.ts";

/**
 * Why an agent's Bash command is refused, or undefined to let it through.
 * `stdin` is the PreToolUse hook's JSON. Input that can't be read lets the
 * command through: the guard must never block the commands that would fix it.
 *
 * It uses only Node built-ins, so it works before `npm ci`.
 */
export function pushRefusal(stdin: string): string | undefined {
  const command = bashCommand(stdin);
  if (command === undefined || !simpleCommands(command).some(skipsPrePush))
    return undefined;
  return "This push skips the pre-push hook, which runs `npm run check`. Fix what `npm run check` reports, then push normally, without `--no-verify` or `-c core.hooksPath`.";
}

/** The command in the hook's input, or undefined when it holds none. */
function bashCommand(stdin: string): string | undefined {
  let input: unknown;
  try {
    input = JSON.parse(stdin);
  } catch {
    return undefined;
  }
  if (typeof input !== "object" || input === null || !("tool_input" in input))
    return undefined;
  const tool = input.tool_input;
  if (typeof tool !== "object" || tool === null || !("command" in tool))
    return undefined;
  return typeof tool.command === "string" ? tool.command : undefined;
}

/**
 * Whether a simple command runs a push that skips `pre-push`. Every word
 * naming git is tried, so any wrapper before it is seen through without a
 * list of wrappers and their options.
 */
function skipsPrePush(words: readonly string[]): boolean {
  return words.some(
    (word, i) =>
      (word === "git" || word.endsWith("/git")) &&
      gitSkipsPrePush(words.slice(i + 1)),
  );
}

/** Git's global options that take the next word as their value. */
const optionsWithValue = new Set([
  "-C",
  "-c",
  "--attr-source",
  "--config-env",
  "--git-dir",
  "--namespace",
  "--super-prefix",
  "--work-tree",
]);

/**
 * `--no-verify` and the prefixes git accepts for it. `--no-ver` is ambiguous
 * with `--no-verbose`, so git rejects it and anything shorter.
 */
const noVerify = new Set(["--no-verify", "--no-verif", "--no-veri"]);

/** Whether git, given these arguments, runs a push that skips `pre-push`. */
function gitSkipsPrePush(args: readonly string[]): boolean {
  let movesHooks = false;
  let i = 0;
  for (; args[i]?.startsWith("-"); i++) {
    const option = args[i] ?? "";
    if (!optionsWithValue.has(option)) continue;
    i++;
    if (option === "-c" && /^core\.hookspath(=|$)/i.test(args[i] ?? ""))
      movesHooks = true;
  }
  if (args[i] !== "push") return false;
  if (movesHooks) return true;
  const rest = args.slice(i + 1);
  const end = rest.indexOf("--");
  return (end === -1 ? rest : rest.slice(0, end)).some((arg) =>
    noVerify.has(arg),
  );
}
