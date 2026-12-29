import { type ParseResult, parse } from "@babel/parser";

export const unfollowable = "unfollowable";

export function namedImports(source: string): string[] | typeof unfollowable {
  let program: ParseResult["program"];
  try {
    ({ program } = parse(source, {
      sourceType: "module",
      plugins: ["typescript"],
    }));
  } catch (error) {
    if (error instanceof SyntaxError) return unfollowable;
    throw error;
  }
  const names = program.body.flatMap((statement) => {
    if (statement.type === "ImportDeclaration")
      return statement.importKind === "type" ? [] : [statement.source.value];
    if (
      statement.type === "ExportAllDeclaration" ||
      statement.type === "ExportNamedDeclaration"
    )
      return statement.exportKind === "type" || !statement.source
        ? []
        : [statement.source.value];
    return [];
  });
  for (const node of nodesIn(program)) {
    if (namesRequire(node)) return unfollowable;
    if (!isDynamicImport(node)) continue;
    const { source: name } = node;
    if (!("value" in name) || typeof name.value !== "string")
      return unfollowable;
    names.push(name.value);
  }
  return names;
}

function* nodesIn(node: object): Generator<object> {
  yield node;
  for (const child of Object.values(node))
    if (typeof child === "object" && child !== null) yield* nodesIn(child);
}

function namesRequire(node: object): boolean {
  return (
    "type" in node &&
    node.type === "Identifier" &&
    "name" in node &&
    (node.name === "require" || node.name === "createRequire")
  );
}

function isDynamicImport(node: object): node is { source: object } {
  return "type" in node && node.type === "ImportExpression";
}
