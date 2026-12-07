import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as z from "zod";
import type { ThrowawayClone } from "../git/clone.ts";
import { readIfFile } from "./ledger.ts";
import type { TestResult } from "./test-reporter.ts";

/**
 * What a named test did. One whose file was still running at the timeout
 * failed, unless it had already passed.
 */
export type Outcome = "passed" | "failed" | "not-run";

const reporter = fileURLToPath(new URL("./test-reporter.ts", import.meta.url));

const testResult: z.ZodType<TestResult> = z.object({
  name: z.string(),
  passed: z.boolean(),
});

/**
 * Runs the tests titled `names` in one test file of the clone, and returns
 * each one's outcome. Titles match exactly, as a test's innermost title; when
 * several tests share one, it fails if any of them does. Node's name filter
 * never reaches a subtest, so `wholeFile` runs the file without it.
 */
export async function runTests(
  clone: ThrowawayClone,
  file: string,
  names: readonly string[],
  options: { wholeFile: boolean; timeout: number },
): Promise<Map<string, Outcome>> {
  const results = join(await mkdtemp(join(clone.temp, "run-")), "results");
  // A pattern also matches titles it ends, so the results are matched again.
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
      join(clone.root, file),
    ],
    {
      cwd: clone.root,
      env: testEnv(clone.env),
      stdio: "ignore",
      timeout: options.timeout,
      killSignal: "SIGKILL",
    },
  );
  await once(child, "close");
  const timedOut = child.signalCode === "SIGKILL";

  const outcomes = new Map<string, Outcome>(
    names.map((name) => [name, timedOut ? "failed" : "not-run"]),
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

/**
 * The environment without what Node sets inside a test run: with it, a test
 * process would report to that run instead of to our reporter.
 */
function testEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const kept = Object.entries(env).filter(
    ([key]) => !key.startsWith("NODE_TEST_"),
  );
  // Left out rather than unset, Node would copy its own value to the child.
  return { ...Object.fromEntries(kept), NODE_V8_COVERAGE: undefined };
}

function escapeRegExp(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
}
