import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as z from "zod";
import type { ThrowawayClone } from "../git/clone.ts";
import { readIfFile } from "./ledger.ts";
import type { TestResult } from "./test-reporter.ts";

export type Outcome = "passed" | "failed" | "not-run";

const reporter = fileURLToPath(new URL("./test-reporter.ts", import.meta.url));

const testResult: z.ZodType<TestResult> = z.object({
  name: z.string(),
  passed: z.boolean(),
});

export async function runTests(
  clone: ThrowawayClone,
  file: string,
  names: readonly string[],
  options: { wholeFile: boolean; timeout: number },
): Promise<Map<string, Outcome>> {
  const results = join(await mkdtemp(join(clone.temp, "run-")), "results");
  // Node's name filter never reaches a subtest, so `wholeFile` runs the file without it.
  const filters = options.wholeFile
    ? []
    : names.map((name) => `--test-name-pattern=${escapeRegExp(name)}$`);
  // The file runs without --test, so that killing this one process ends it.
  const child = spawn(
    process.execPath,
    [
      ...filters,
      `--test-reporter=${reporter}`,
      `--test-reporter-destination=${results}`,
      join(clone.realRoot, file),
    ],
    {
      cwd: clone.realRoot,
      env: clone.env,
      stdio: "ignore",
      timeout: options.timeout,
      killSignal: "SIGKILL",
    },
  );
  await once(child, "close");

  const outcomes = new Map<string, Outcome>(
    names.map((name) => [name, "not-run"]),
  );
  const failed = new Set<string>();
  const lines = ((await readIfFile(results)) ?? "").split("\n");
  // A killed run can leave its last line cut short.
  for (const line of lines.slice(0, -1)) {
    const { name, passed } = testResult.parse(JSON.parse(line));
    if (!outcomes.has(name)) continue;
    if (!passed) failed.add(name);
    outcomes.set(name, failed.has(name) ? "failed" : "passed");
  }
  return outcomes;
}

function escapeRegExp(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
}
