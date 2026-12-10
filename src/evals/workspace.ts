export type WorkspaceFile = {
  path: string;
  hashedAs?: string;
};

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
