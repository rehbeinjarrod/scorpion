import { type ParseResult, parse } from "@babel/parser";

export const unfollowable = "unfollowable";

export function namedImports(source: string): string[] | typeof unfollowable {
  let parsed: ParseResult;
  try {
    parsed = parse(source, { sourceType: "module", plugins: ["typescript"] });
  } catch {
    return unfollowable;
  }
  const names: string[] = [];
  for (const node of nodesIn(parsed.program)) {
    if (namesRequire(node)) return unfollowable;
    if (!namesModule(node) || isTypeOnly(node)) continue;
    const { value } = node.source;
    if (typeof value !== "string") return unfollowable;
    names.push(value);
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
    "name" in node && (node.name === "require" || node.name === "createRequire")
  );
}

function namesModule(node: object): node is { source: { value?: unknown } } {
  return "source" in node && node.source !== null;
}

function isTypeOnly(node: object): boolean {
  return (
    ("importKind" in node && node.importKind === "type") ||
    ("exportKind" in node && node.exportKind === "type")
  );
}
