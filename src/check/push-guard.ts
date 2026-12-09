import { findCommandsAtAnyDepth, type UnexpandedWord } from "./shell-words.ts";

export type PushVerdict =
  | { refused: false }
  | { refused: true; reason: string };

export function judgePush(stdin: string): PushVerdict {
  const command = bashCommand(stdin);
  const inputHoldsNoCommand = command === undefined;
  if (inputHoldsNoCommand) return { refused: false };
  if (!findCommandsAtAnyDepth(command).some(skipsPrePush))
    return { refused: false };
  return {
    refused: true,
    reason:
      "This push skips the pre-push hook, which runs `npm run check`. Fix what `npm run check` reports, then push normally, without `--no-verify` or `-c core.hooksPath`.",
  };
}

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

function skipsPrePush(words: readonly UnexpandedWord[]): boolean {
  return argsAfterEachWordNamingGit(words).some(gitSkipsPrePush);
}

function argsAfterEachWordNamingGit(
  words: readonly UnexpandedWord[],
): UnexpandedWord[][] {
  return words.flatMap((word, i) =>
    word === "git" || word.endsWith("/git") ? [words.slice(i + 1)] : [],
  );
}

const gitGlobalOptionsWithValue = new Set([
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

function gitSkipsPrePush(args: readonly UnexpandedWord[]): boolean {
  let movesHooks = false;
  let i = 0;
  for (; args[i]?.startsWith("-"); i++) {
    const option = args[i] ?? "";
    if (!gitGlobalOptionsWithValue.has(option)) continue;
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
