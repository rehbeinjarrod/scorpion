import type { TestEvent } from "node:test/reporters";

export type TestResult = { name: string; passed: boolean };

/** Why Node fails a test whose own code it may never have run. */
const notRun = new Set<unknown>(["cancelledByParent", "hookFailed"]);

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
