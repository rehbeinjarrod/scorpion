import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import * as z from "zod";
import type { ThrowawayClone } from "../git/clone.ts";

export class StrykerError extends Error {}

const configPath = "stryker.config.json";

const configSchema = z.looseObject({
  thresholds: z.object({ break: z.number() }),
  tap: z.looseObject({ testFiles: z.array(z.string()) }),
  dryRunTimeoutMinutes: z.number(),
});

type Config = z.infer<typeof configSchema>;

const position = z.object({ line: z.number(), column: z.number() });

const mutantSchema = z.object({
  status: z.enum([
    "Killed",
    "Survived",
    "NoCoverage",
    "Timeout",
    "CompileError",
    "RuntimeError",
    "Ignored",
    "Pending",
  ]),
  replacement: z.string(),
  /** Lines and columns count from 1, and the end is just past the text. */
  location: z.object({ start: position, end: position }),
});

const reportSchema = z.object({
  files: z.record(
    z.string(),
    z.object({ source: z.string(), mutants: z.array(mutantSchema) }),
  ),
});

export type Mutant = z.infer<typeof mutantSchema>;

export type Report = z.infer<typeof reportSchema>;

export async function runStryker(
  clone: ThrowawayClone,
  mutate: readonly string[],
  testFiles?: readonly string[],
): Promise<Report> {
  const config = await readConfig(clone);
  if (testFiles === undefined) return run(clone, mutate, config);
  const tap = { ...config.tap, testFiles: testFiles.map(escapeGlob) };
  return run(clone, mutate, { ...config, tap });
}

function escapeGlob(path: string): string {
  return path.replace(/[?*()[\]{}]/g, "[$&]");
}

export async function listMutants(
  clone: ThrowawayClone,
  files: readonly string[],
): Promise<Report> {
  const empty = join(clone.temp, "empty.test.mjs");
  await writeFile(empty, "");
  return runStryker(clone, files, [empty]);
}

export async function readFloor(clone: ThrowawayClone): Promise<number> {
  return (await readConfig(clone)).thresholds.break;
}

export async function readTestPatterns(
  clone: ThrowawayClone,
): Promise<string[]> {
  return (await readConfig(clone)).tap.testFiles;
}

async function readConfig(clone: ThrowawayClone): Promise<Config> {
  try {
    const source = await readFile(join(clone.realRoot, configPath), "utf8");
    return configSchema.parse(JSON.parse(source));
  } catch (error) {
    throw new StrykerError(
      `${configPath} must be JSON with tap.testFiles, a limit on the initial run, dryRunTimeoutMinutes, and a floor, thresholds.break: ${error}`,
    );
  }
}

async function run(
  clone: ThrowawayClone,
  mutate: readonly string[],
  // Left out, as exit 1 would mean both a low score and a failed run.
  { thresholds: _, ...config }: Config,
): Promise<Report> {
  const reportPath = join(clone.temp, "report.json");
  const runConfigPath = join(clone.temp, configPath);
  await writeFile(
    runConfigPath,
    JSON.stringify({
      ...config,
      mutate,
      // StrykerJS's sandbox mode crashes on TypeScript 7.
      inPlace: true,
      // Colours would split the line that says the initial run timed out.
      allowConsoleColors: false,
      tempDirName: join(clone.temp, "stryker"),
      reporters: ["json"],
      jsonReporter: { fileName: reportPath },
    }),
  );
  const packagePath = import.meta.resolve("@stryker-mutator/core/package.json");
  const stryker = fileURLToPath(new URL("./bin/stryker.js", packagePath));
  const child = spawn(process.execPath, [stryker, "run", runConfigPath], {
    cwd: clone.realRoot,
    env: clone.env,
  });
  const [stdout, stderr, [exitCode]] = await Promise.all([
    text(child.stdout),
    text(child.stderr),
    once(child, "close"),
  ]);
  if (
    exitCode !== 0 &&
    /ERROR DryRunExecutor Initial test run timed out!$/m.test(stdout)
  )
    throw new StrykerError(
      `StrykerJS's initial run, of the tests with nothing mutated, hit its limit of ${config.dryRunTimeoutMinutes} minutes, which dryRunTimeoutMinutes in ${configPath} sets.`,
    );
  if (exitCode !== 0)
    throw new StrykerError(`StrykerJS failed:\n${stdout}${stderr}`);
  return reportSchema.parse(JSON.parse(await readFile(reportPath, "utf8")));
}
