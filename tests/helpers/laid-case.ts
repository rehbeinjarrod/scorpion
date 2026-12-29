import { execFile } from "node:child_process";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { cleanEnv } from "./git.ts";
import { makeTempFolder } from "./temp-folder.ts";

const execFileAsync = promisify(execFile);

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

type LaidCase = { workspace: string; filesNamingIt: string[] };

const laidFolder = await makeTempFolder("laid");
const laidCases = new Map<string, Promise<LaidCase>>();

/**
 * Runs the case's scaffold once per test file, then gives each caller a copy of
 * the workspace: running a scaffold takes about a second, and copying one, 10 ms.
 */
export async function layCase(evalCase: string): Promise<string> {
  // Before the shared laying is awaited: node:test would then give the folder's
  // removal to the test the scaffold ran for.
  const workspace = await makeTempFolder("graders");
  const laying = laidCases.get(evalCase) ?? runScaffold(evalCase);
  laidCases.set(evalCase, laying);
  const laid = await laying;
  await execFileAsync("cp", ["-a", `${laid.workspace}/.`, workspace]);
  for (const file of laid.filesNamingIt) {
    const path = join(workspace, file);
    const text = await readFile(path, "utf8");
    await writeFile(path, text.replaceAll(laid.workspace, workspace));
  }
  return workspace;
}

async function runScaffold(evalCase: string): Promise<LaidCase> {
  const folder = join(laidFolder, evalCase);
  const workspace = join(folder, "workspace");
  const home = join(folder, "home");
  await mkdir(workspace, { recursive: true });
  await mkdir(home);
  await execFileAsync("bash", [join(repoRoot, evalCase, "scaffold.sh")], {
    cwd: workspace,
    env: cleanEnv({ HOME: home }),
  });
  return { workspace, filesNamingIt: await filesNaming(workspace) };
}

async function filesNaming(workspace: string): Promise<string[]> {
  const naming: string[] = [];
  for (const entry of await readdir(workspace, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    if ((await readFile(path)).includes(workspace))
      naming.push(path.slice(workspace.length + 1));
  }
  return naming;
}
