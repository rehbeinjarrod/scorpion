import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import * as z from "zod";
import type { ThrowawayClone } from "../git/clone.ts";

/** StrykerJS didn't finish, e.g. because a test fails with nothing mutated. */
export class StrykerError extends Error {}

/** The repo's StrykerJS configuration, from its root. */
const configPath = "stryker.config.json";

const configSchema = z.looseObject({
  thresholds: z.looseObject({ break: z.number() }),
});

const position = z.object({ line: z.number(), column: z.number() });

const reportSchema = z.object({
  files: z.record(
    z.string(),
    z.object({
      source: z.string(),
      mutants: z.array(
        z.object({
          status: z.string(),
          replacement: z.string().optional(),
          location: z.object({ start: position, end: position }),
        }),
      ),
    }),
  ),
});

/** StrykerJS's JSON report, as far as it is used. */
export type Report = z.infer<typeof reportSchema>;

export type StrykerRun = {
  report: Report;
  /** The lowest score a full run may have: the configuration's `break`. */
  floor: number;
};

/**
 * Runs StrykerJS in the clone on what the `mutate` patterns name, with the
 * clone's configuration. Throws a `StrykerError` when it doesn't finish.
 */
export async function runStryker(
  clone: ThrowawayClone,
  mutate: readonly string[],
): Promise<StrykerRun> {
  const config = configSchema.parse(
    JSON.parse(await readFile(join(clone.root, configPath), "utf8")),
  );
  const reportPath = join(clone.temp, "report.json");
  const runConfigPath = join(clone.temp, configPath);
  await writeFile(
    runConfigPath,
    JSON.stringify({
      ...config,
      mutate,
      // StrykerJS's sandbox mode crashes on TypeScript 7.
      inPlace: true,
      tempDirName: join(clone.temp, "stryker"),
      reporters: ["json"],
      jsonReporter: { fileName: reportPath },
      // Exit 1 would mean both a low score and a failed run.
      thresholds: { ...config.thresholds, break: null },
    }),
  );
  const packagePath = import.meta.resolve("@stryker-mutator/core/package.json");
  const child = spawn(
    process.execPath,
    [
      fileURLToPath(new URL("./bin/stryker.js", packagePath)),
      "run",
      runConfigPath,
    ],
    { cwd: clone.root, env: clone.env, stdio: ["ignore", "pipe", "pipe"] },
  );
  const [stdout, stderr, [exitCode]] = await Promise.all([
    text(child.stdout),
    text(child.stderr),
    once(child, "close"),
  ]);
  if (exitCode !== 0)
    throw new StrykerError(`StrykerJS failed:\n${stdout}${stderr}`);
  return {
    report: reportSchema.parse(JSON.parse(await readFile(reportPath, "utf8"))),
    floor: config.thresholds.break,
  };
}
