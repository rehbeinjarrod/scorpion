import type { TestEvent } from "node:test/reporters";

/** One test's result, as a line of JSON. */
export type TestResult = { name: string; passed: boolean };

/** Why Node fails a test whose own code it may never have run. */
const notRun = new Set<unknown>(["cancelledByParent", "hookFailed"]);

/**
 * A `node:test` reporter that writes a `TestResult` line for each test that
 * ran. A suite isn't a test. Nor is a skipped or todo test one that ran: the
 * first never fails, and the second's failure doesn't count. A test that
 * failed only because a hook did, or was cancelled, didn't run either.
 */
export default async function* report(
  events: AsyncIterable<TestEvent>,
): AsyncGenerator<string> {
  for await (const event of events) {
    if (event.type !== "test:pass" && event.type !== "test:fail") continue;
    const { name, details, skip, todo } = event.data;
    if (details.type === "suite") continue;
    if (skip !== undefined || todo !== undefined) continue;
    if (event.type === "test:fail") {
      const { error } = event.data.details;
      if ("failureType" in error && notRun.has(error.failureType)) continue;
    }
    const result: TestResult = { name, passed: event.type === "test:pass" };
    yield `${JSON.stringify(result)}\n`;
  }
}
