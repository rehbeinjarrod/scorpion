export type WorkspaceFile = {
  /** A file or folder, from the repo root. */
  path: string;
  /** When set, the hash reads this file in place of `path`. */
  hashedAs?: string;
};

/**
 * What the scaffold copies into each eval workspace, and so what every
 * case's hash covers. Production `node_modules` follows from the lockfile.
 */
export const workspaceFiles: readonly WorkspaceFile[] = [
  { path: "docs/research/AGENTS.md" },
  { path: "docs/templates/docs/research-clipping-clipper.json" },
  { path: "docs/templates/docs/research-report.md" },
  { path: "docs/templates/docs/wiki-page.md" },
  { path: "evals/fixtures/wiki" },
  { path: "package.json" },
  { path: "package-lock.json" },
  { path: "scripts" },
  { path: "src" },
  { path: "node_modules", hashedAs: "package-lock.json" },
];
