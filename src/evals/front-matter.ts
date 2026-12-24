const toClosingLine =
  /^\uFEFF?---\r?\n([\s\S]*?)\r?\n(---|\.\.\.)[ \t]*(?:\r?\n|$)/;

export function frontMatterMisreadByCli(text: string): string | undefined {
  const [, held, close] = toClosingLine.exec(text) ?? [];
  if (held?.includes("---"))
    return "holds `---` inside its front matter, but claude plugin eval ends front matter at the first `---` and drops or refuses the rest: take it out, or in a regex write it as -{3}";
  if (close === "...")
    return "closes its front matter with `...`, but claude plugin eval ends front matter only at a `---`: close it with `---`";
  return undefined;
}
