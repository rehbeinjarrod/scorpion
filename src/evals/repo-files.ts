import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { join, posix } from "node:path";
import { listGitPaths } from "../git/run.ts";
import { isMissing } from "./files.ts";

export function sha256(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

export type FileToLay = {
  content: string | Buffer;
  sha: string;
  executable: boolean;
};

export function fileToLay(
  content: string | Buffer,
  executable = false,
): FileToLay {
  return { content, sha: sha256(content), executable };
}

export type Origin = { path: string; as: "files" | "stub" | "hooks" | "cli" };

// firstOrigin sets the file's place in the hash, even when a later origin
// lays its content over the first one's.
export type LaidFile = FileToLay & { origin?: Origin; firstOrigin?: Origin };

export type FilesToLay = Map<string, LaidFile>;

export type Laid = { path: string; to: string };

const ownerExecutes = 0o100;

export class RepoFiles {
  readonly #root: string;
  readonly #paths: string[];
  readonly #reads = new Map<string, Promise<FileToLay | undefined>>();
  constructor(root: string, paths: string[]) {
    this.#root = root;
    this.#paths = [...new Set(paths)].sort();
  }

  static async list(root: string, env: NodeJS.ProcessEnv): Promise<RepoFiles> {
    const paths = await listGitPaths(
      root,
      env,
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
    );
    return new RepoFiles(root, paths);
  }

  under(path: string): string[] {
    return this.#paths.filter(
      (file) => file === path || file.startsWith(`${path}/`),
    );
  }

  holds(path: string): boolean {
    return this.under(path).length > 0;
  }

  #read(file: string): Promise<FileToLay | undefined> {
    const read = this.#reads.get(file) ?? this.#load(file);
    this.#reads.set(file, read);
    return read;
  }

  async #load(file: string): Promise<FileToLay | undefined> {
    const path = join(this.#root, file);
    try {
      const { mode } = await stat(path);
      return fileToLay(await readFile(path), (mode & ownerExecutes) !== 0);
    } catch (error) {
      // git still lists a tracked file deleted from the checkout.
      if (isMissing(error)) return undefined;
      throw error;
    }
  }

  async read(file: string): Promise<FileToLay | undefined> {
    return this.#paths.includes(file) ? this.#read(file) : undefined;
  }

  async toLay(laid: readonly Laid[]): Promise<FilesToLay> {
    const files: FilesToLay = new Map();
    for (const { path, to } of laid)
      for (const file of this.under(path)) {
        const read = await this.#read(file);
        if (read === undefined) continue;
        const target = posix.join(to, file.slice(path.length));
        const origin: Origin = { path, as: "files" };
        const firstOrigin = files.get(target)?.firstOrigin ?? origin;
        files.set(target, { ...read, origin, firstOrigin });
      }
    return files;
  }
}
