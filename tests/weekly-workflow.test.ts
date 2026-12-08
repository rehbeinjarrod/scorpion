import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

type Step = {
  uses?: string;
  if?: string;
  run?: string;
  with?: Record<string, unknown>;
};

type Job = {
  if?: string;
  needs?: unknown;
  "continue-on-error"?: unknown;
  steps: Step[];
};

function readWorkflow(): {
  on: Record<string, unknown>;
  jobs: Record<string, Job>;
} {
  const path = join(repoRoot, ".github", "workflows", "weekly.yml");
  return parse(readFileSync(path, "utf8"));
}

describe("the weekly workflow", () => {
  test("runs once a week and by hand, and on no pull request or push", () => {
    const { on } = readWorkflow();
    assert.deepEqual(Object.keys(on).sort(), ["schedule", "workflow_dispatch"]);
    const schedule = on.schedule as { cron: string }[];
    assert.equal(schedule.length, 1);
    // A fixed minute and hour, on one day of the week.
    assert.match(String(schedule[0]?.cron), /^\d+ \d+ \* \* [0-6]$/);
  });

  test("has one job for mutate and one for specs pinned, and neither waits for the other", () => {
    const { jobs } = readWorkflow();
    assert.deepEqual(Object.keys(jobs).sort(), ["mutate", "pinned"]);
    for (const job of Object.values(jobs)) {
      assert.equal(job.needs, undefined);
      assert.equal(job.if, undefined);
      // With it, a failed job would leave the run green, and GitHub silent.
      assert.equal(job["continue-on-error"], undefined);
    }
  });

  test("the mutate job covers the whole scope on Node 24, and uploads its report even when it fails", () => {
    assertReportJob("mutate", "npm run --silent mutate");
  });

  test("the pinned job covers every ledger on Node 24, and uploads its report even when it fails", () => {
    assertReportJob("pinned", "npm run --silent specs -- pinned");
  });
});

/**
 * Asserts that a job installs, runs `command` and nothing else on Node 24, and
 * always uploads its output.
 */
function assertReportJob(name: string, command: string) {
  const steps = readWorkflow().jobs[name]?.steps ?? [];
  const setup = steps.find((s) => s.uses?.startsWith("actions/setup-node@"));
  assert.equal(setup?.with?.["node-version"], "24");

  const report = `${name}-report.json`;
  assert.deepEqual(
    steps.filter((s) => s.run !== undefined),
    [{ run: "npm ci" }, { run: `${command} > ${report}` }],
  );

  const upload = steps.at(-1);
  assert.match(String(upload?.uses), /^actions\/upload-artifact@/);
  assert.equal(upload?.if, "always()");
  assert.deepEqual(upload?.with, { name: `${name}-report`, path: report });
}
