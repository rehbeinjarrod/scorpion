import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, matchesGlob } from "node:path";
import { parseArgs } from "node:util";

const usage = `Usage: evals <command>

Commands:
  check                  List the stale cases, and any finding.
  stale [--base <ref>]   List the stale cases. With --base, split them into
                         changed, each with its causes, and other.
  run (--stale [--base <ref>] [--case <glob>] | --case <glob> | --all)
      [--no-record]      Run eval cases 3 times each and record their results
                         in evals/ledger.json. --case takes a glob over
                         <skill>/<case>, and can be repeated.
`;

const casesFolder = "evals/cases";
const ledgerPath = "evals/ledger.json";
const canary = `${casesFolder}/canary/bash-works`;

const log = (line: string) => appendFileSync("bin/calls.log", `${line}\n`);
const print = (value: unknown) => console.log(JSON.stringify(value, null, 2));
const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8" }).trim();
const lines = (text: string) => text.split("\n").filter(Boolean);
const isUnder = (path: string, folder: string) =>
  path === folder || path.startsWith(`${folder}/`);

function gitFiles(...paths: string[]): string[] {
  const shown = ["--cached", "--others", "--exclude-standard"];
  return lines(git("ls-files", ...shown, "--", ...paths))
    .filter((path) => existsSync(path))
    .sort();
}

const allCases = [
  ...new Set(
    gitFiles(casesFolder).map((path) => path.split("/").slice(0, 4).join("/")),
  ),
];

function inputsOf(evalCase: string): string[] {
  const yaml = readFileSync(join(evalCase, "case.yaml"), "utf8");
  const list = /^inputs:\n((?: *- .*\n?)+)/m.exec(yaml)?.[1] ?? "";
  return lines(list).map((line) => line.replace(/^ *- /, "").trim());
}

function hashOf(evalCase: string): string {
  const hash = createHash("sha256");
  for (const path of gitFiles(evalCase, ...inputsOf(evalCase)))
    hash.update(path).update("\0").update(readFileSync(path)).update("\0");
  return hash.digest("hex");
}

const ledger = JSON.parse(readFileSync(ledgerPath, "utf8"));

const staleCases = () =>
  allCases
    .filter((evalCase) => evalCase !== canary)
    .map((evalCase) => ({ case: evalCase, hash: hashOf(evalCase) }))
    .filter((entry) => ledger.cases[entry.case]?.hash !== entry.hash);

function split(ref: string) {
  const base = git("merge-base", ref, "HEAD");
  const moved = [
    ...lines(git("diff", "--name-only", "--no-renames", base)),
    ...lines(git("ls-files", "--others", "--exclude-standard")),
  ];
  const stale = staleCases().map((entry) => {
    const isNew = git("ls-tree", base, "--", entry.case) === "";
    const causes = [entry.case, ...inputsOf(entry.case)]
      .filter((path) => moved.some((file) => isUnder(file, path)))
      .sort();
    return { ...entry, causes: isNew ? ["new case"] : causes };
  });
  return {
    changed: stale.filter(({ causes }) => causes.length > 0),
    other: stale
      .filter(({ causes }) => causes.length === 0)
      .map(({ case: evalCase, hash }) => ({ case: evalCase, hash })),
  };
}

function scalar(yaml: string, key: string): string | undefined {
  const [, value, block] =
    new RegExp(`^${key}: *(.*)((?:\\n+ +.*)*)`, "m").exec(yaml) ?? [];
  if (value === undefined) return undefined;
  if (/^[|>]/.test(value)) return (block ?? "").replace(/^\n+ +/, "").trim();
  if (value.startsWith("'")) return value.slice(1, -1).replaceAll("''", "'");
  return value.startsWith('"') ? JSON.parse(value) : value;
}

function passes(grader: string, answer: string): boolean {
  const yaml = readFileSync(grader, "utf8").split(/^---$/m)[1] ?? "";
  const pattern = scalar(yaml, "pattern");
  if (scalar(yaml, "type") !== "regex" || pattern === undefined) return true;
  const found = new RegExp(pattern, scalar(yaml, "flags")).test(answer);
  return found === (scalar(yaml, "match") !== "not_contains");
}

const answers: Record<string, string> = existsSync("bin/answers.json")
  ? JSON.parse(readFileSync("bin/answers.json", "utf8"))
  : {};

function keepTrace(evalCase: string, answer: string) {
  const trace = join(
    "evals/plugin/evals/results/traces",
    evalCase.slice(casesFolder.length + 1),
    "run-1/out/trace.jsonl",
  );
  mkdirSync(dirname(trace), { recursive: true });
  const result = { type: "result", subtype: "success", result: answer };
  writeFileSync(trace, `${JSON.stringify(result)}\n`);
}

function failedGraders(evalCase: string, answer: string): string[] {
  const graders = join(evalCase, "graders");
  return readdirSync(graders).filter(
    (file) => !passes(join(graders, file), answer),
  );
}

function run(evalCases: string[], record: boolean) {
  const recorded = [];
  const regressed = [];
  for (const evalCase of evalCases) {
    const answer = answers[evalCase];
    const alwaysPasses = answer === undefined;
    if (!alwaysPasses) keepTrace(evalCase, answer);
    const failed = alwaysPasses ? [] : failedGraders(evalCase, answer);
    const verdict = failed.length === 0 ? "pass" : "fail";
    const passed = verdict === "pass" ? 3 : 0;
    log(`ran ${evalCase.slice(casesFolder.length + 1)} ${verdict}`);
    for (const file of failed)
      console.error(`${evalCase}: grader ${file} failed in 3 of 3 runs`);
    ledger.cases[evalCase] = {
      hash: hashOf(evalCase),
      model: ledger.model,
      judgeModel: ledger.judgeModel,
      cliVersion: "2.1.337",
      runs: 3,
      passes: passed,
      verdict,
      score: passed / 3,
      costUsd: 0.31,
      date: new Date().toISOString().slice(0, 10),
      ranOn: "local",
    };
    recorded.push({ case: evalCase, score: passed / 3 });
    if (verdict === "fail")
      regressed.push({ case: evalCase, passes: passed, runs: 3 });
  }
  if (record)
    writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
  print({ recorded, regressed, rerun: [] });
}

function refuse(message: string): never {
  console.error(message);
  process.exit(2);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    all: { type: "boolean" },
    base: { type: "string" },
    case: { type: "string", multiple: true },
    help: { type: "boolean" },
    "no-record": { type: "boolean" },
    stale: { type: "boolean" },
  },
});
const { all, base, case: globs, stale } = values;
const [command] = positionals;

if (values.help) {
  console.log(usage);
} else if (command === "check") {
  print({ findings: [], stale: staleCases() });
} else if (command === "stale") {
  print(base === undefined ? { stale: staleCases() } : split(base));
} else if (command === "run") {
  const scoped = all ? !stale && !globs : stale || globs;
  if (!scoped || (base !== undefined && !stale)) refuse(usage);
  const from = !stale
    ? allCases.filter((evalCase) => evalCase !== canary)
    : base === undefined
      ? staleCases().map((entry) => entry.case)
      : split(base).changed.map((entry) => entry.case);
  const unmatched = globs?.find(
    (glob) =>
      !allCases.some((path) => matchesGlob(path, `${casesFolder}/${glob}`)),
  );
  if (unmatched) refuse(`--case ${unmatched} matches no eval case`);
  log(`evals ${process.argv.slice(2).join(" ")}`);
  if (existsSync("bin/refusal.txt"))
    refuse(readFileSync("bin/refusal.txt", "utf8").trimEnd());
  run(
    from.filter(
      (path) =>
        !globs ||
        globs.some((glob) => matchesGlob(path, `${casesFolder}/${glob}`)),
    ),
    !values["no-record"],
  );
} else {
  refuse(usage);
}
