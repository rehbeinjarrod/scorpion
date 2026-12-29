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

export async function copyOfLaidCase(casePath: string): Promise<string> {
  // Before the shared laying is awaited: node:test would then give the folder's
  // removal to the test the scaffold ran for.
  const workspace = await makeTempFolder("case");
  const laying = laidCases.get(casePath) ?? runScaffold(casePath);
  laidCases.set(casePath, laying);
  const laid = await laying;
  await execFileAsync("cp", ["-a", `${laid.workspace}/.`, workspace]);
  for (const file of laid.filesNamingIt) {
    const path = join(workspace, file);
    const text = await readFile(path, "latin1");
    const repointed = text.replaceAll(
      asLatin1(laid.workspace),
      asLatin1(workspace),
    );
    await writeFile(path, repointed, "latin1");
  }
  return workspace;
}

function asLatin1(path: string): string {
  return Buffer.from(path).toString("latin1");
}

async function runScaffold(casePath: string): Promise<LaidCase> {
  const folder = join(laidFolder, casePath);
  const workspace = join(folder, "workspace");
  const home = join(folder, "home");
  await mkdir(workspace, { recursive: true });
  await mkdir(home);
  // Git's detached maintenance would go on changing the workspace while it is
  // read and copied. Set in the home folder, as a push drops GIT_CONFIG_* variables.
  await writeFile(join(home, ".gitconfig"), "[maintenance]\n\tauto = false\n");
  await execFileAsync("bash", [join(repoRoot, casePath, "scaffold.sh")], {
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
