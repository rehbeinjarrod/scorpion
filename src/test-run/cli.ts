import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sweptFolderPrefix } from "../git/clone.ts";
import { removeTempFolder } from "../git/remove.ts";

export type TestRunInput = {
  args: readonly string[];
  cwd: string;
  tempFolder?: string;
  childEnv?: NodeJS.ProcessEnv;
  output?: { stdout: number; stderr: number };
};

export type TestRunOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const usage = `Usage: test <node test runner flags and files>

Runs node --test with the flags and files it is given, passes its output
through and exits with its exit code. The test script in package.json gives it
the coverage floors and the test files; anything after npm test -- is added to
them.

The run's temporary files, its coverage data among them, go in a
scorpion-coverage-* folder of its own in the system temp folder. It removes the
folder when it ends or is stopped by SIGHUP, SIGINT, SIGQUIT or SIGTERM, which
make it exit 1. temp sweep removes one a killed run left.

To run one test file without the floors: node --test tests/<name>.test.ts
Given no flag or file, prints this and exits 2.
`;

const stopSignals = ["SIGHUP", "SIGINT", "SIGQUIT", "SIGTERM"] as const;

export async function runTestRun(input: TestRunInput): Promise<TestRunOutput> {
  if (input.args.includes("--help"))
    return { exitCode: 0, stdout: usage, stderr: "" };
  if (input.args.length === 0)
    return { exitCode: 2, stdout: "", stderr: usage };
  const { stdout, stderr } = input.output ?? { stdout: 1, stderr: 2 };
  const stopped = new AbortController();
  const stop = () => stopped.abort();
  for (const signal of stopSignals) process.on(signal, stop);
  let folder: string | undefined;
  try {
    folder = mkdtempSync(
      join(input.tempFolder ?? tmpdir(), `${sweptFolderPrefix}coverage-`),
    );
    const child = spawn(process.execPath, ["--test", ...input.args], {
      cwd: input.cwd,
      env: {
        ...(input.childEnv ?? process.env),
        // Node writes coverage to a folder it makes in the temp folder, and
        // only copies it to NODE_V8_COVERAGE once the tests end.
        TMPDIR: folder,
        // Left out rather than unset, Node would copy its own value to the child.
        NODE_V8_COVERAGE: undefined,
      },
      stdio: [0, stdout, stderr],
    });
    // Node's runner ends its test processes on SIGTERM, but not on SIGHUP.
    stopped.signal.addEventListener("abort", () => child.kill("SIGTERM"));
    const [code] = await once(child, "close");
    const exitCode = stopped.signal.aborted ? 1 : (code ?? 1);
    return { exitCode, stdout: "", stderr: "" };
  } finally {
    if (folder !== undefined)
      await removeTempFolder(folder, process.getuid?.());
    for (const signal of stopSignals) process.off(signal, stop);
  }
}
