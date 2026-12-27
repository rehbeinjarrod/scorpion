import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";

export function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function assertEnds(pid: number): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (isRunning(pid)) {
    assert.ok(Date.now() < deadline, `process ${pid} is still running`);
    await sleep(20);
  }
}
