import * as z from "zod";

const fromRepoRoot = z.string().brand<"RepoPath">();

export type RepoPath = z.infer<typeof fromRepoRoot>;

export function repoPath(pathFromRoot: string): RepoPath {
  return fromRepoRoot.parse(pathFromRoot);
}
