import { type ParseResult, parse } from "@babel/parser";

type Program = ParseResult["program"];
type Statement = Program["body"][number];
type Expression = Extract<
  Statement,
  { type: "ExpressionStatement" }
>["expression"];
type Call = Extract<Expression, { type: "CallExpression" }>;

const describeNames = new Set(["describe", "suite"]);
const hookNames = new Set(["before", "beforeEach", "after", "afterEach"]);

export type TestCall = {
  title: string;
  text: string;
  sharedCode: () => string[];
};

export type TestFile =
  | { ok: true; hasSyntaxErrors: boolean; tests: TestCall[] }
  | { ok: false; message: string };

export function readTestFile(source: string): TestFile {
  let parsed: ParseResult;
  try {
    parsed = parse(source, {
      sourceType: "module",
      plugins: ["typescript"],
      errorRecovery: true,
    });
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { ok: false, message: error.message };
  }
  return {
    ok: true,
    hasSyntaxErrors: parsed.errors.length > 0,
    tests: [...testCalls(parsed.program, [])].map(
      ({ title, call, describes }) => ({
        title,
        text: textIn(source, call),
        sharedCode: () => sharedCode(source, parsed.program, call, describes),
      }),
    ),
  };
}

type PlacedTest = { title: string; call: Call; describes: Statement[] };

function* testCalls(
  node: object,
  describes: Statement[],
): Generator<PlacedTest> {
  let around = describes;
  if (isCall(node)) {
    const title = titleOf(node.arguments[0]);
    if (callsTest(node.callee) && typeof title === "string")
      yield { title, call: node, describes };
    if (callsDescribe(node.callee))
      around = [
        ...describes,
        ...callbackStatements(node).filter(
          (statement) =>
            isHook(statement) || declaredNames(statement).length > 0,
        ),
      ];
  }
  for (const child of childrenOf(node)) yield* testCalls(child, around);
}

function sharedCode(
  source: string,
  program: Program,
  call: Call,
  describes: Statement[],
): string[] {
  const around = [...program.body.filter(isHook), ...describes];
  const reached = new Set<Statement>();
  const toFollow: object[] = [call, ...around];
  for (const node of toFollow) {
    const names = new Set(namesUsedIn(node));
    for (const statement of program.body) {
      if (reached.has(statement)) continue;
      if (!declaredNames(statement).some((name) => names.has(name))) continue;
      reached.add(statement);
      if (statement.type !== "ImportDeclaration") toFollow.push(statement);
    }
  }
  const textOf = (statement: Statement) => textIn(source, statement);
  return [...around.map(textOf), ...[...reached].map(textOf).sort()];
}

function textIn(source: string, node: Statement | Call): string {
  return source.slice(node.start ?? undefined, node.end ?? undefined);
}

function* namesUsedIn(node: object): Generator<string> {
  if (isIdentifier(node)) yield node.name;
  const isComputed = "computed" in node && node.computed;
  for (const [field, child] of Object.entries(node)) {
    if (!isComputed && (field === "key" || field === "property")) continue;
    if (typeof child === "object" && child !== null) yield* namesUsedIn(child);
  }
}

function declaredNames(statement: Statement): string[] {
  if (statement.type === "ImportDeclaration")
    return statement.specifiers.map(({ local }) => local.name);
  const declaration =
    (statement.type === "ExportNamedDeclaration" ||
      statement.type === "ExportDefaultDeclaration") &&
    statement.declaration
      ? statement.declaration
      : statement;
  if (declaration.type === "VariableDeclaration")
    return declaration.declarations.flatMap(({ id }) => [...namesBoundIn(id)]);
  if (!("id" in declaration) || declaration.id?.type !== "Identifier")
    return [];
  return [declaration.id.name];
}

function* namesBoundIn(pattern: object): Generator<string> {
  if (isIdentifier(pattern)) yield pattern.name;
  for (const [field, child] of Object.entries(pattern)) {
    if (["key", "right", "typeAnnotation"].includes(field)) continue;
    if (typeof child === "object" && child !== null) yield* namesBoundIn(child);
  }
}

function isHook(statement: Statement): boolean {
  if (statement.type !== "ExpressionStatement") return false;
  const { expression } = statement;
  if (expression.type !== "CallExpression") return false;
  return hookNames.has(lastName(expression.callee) ?? "");
}

function callbackStatements(call: Call): Statement[] {
  return call.arguments.flatMap((argument) =>
    "body" in argument && argument.body.type === "BlockStatement"
      ? argument.body.body
      : [],
  );
}

function childrenOf(node: object): object[] {
  return Object.values(node).filter(
    (child) => typeof child === "object" && child !== null,
  );
}

function isCall(node: object): node is Call {
  return "type" in node && node.type === "CallExpression";
}

function isIdentifier(node: object): node is { name: string } {
  return "type" in node && node.type === "Identifier";
}

function callsTest(callee: Call["callee"]): boolean {
  if (callee.type === "Identifier")
    return callee.name === "test" || callee.name === "it";
  return (
    callee.type === "MemberExpression" &&
    lastName(callee) === "test" &&
    lastName(callee.object) !== undefined
  );
}

function callsDescribe(callee: Call["callee"]): boolean {
  if (describeNames.has(lastName(callee) ?? "")) return true;
  return (
    callee.type === "MemberExpression" &&
    describeNames.has(lastName(callee.object) ?? "")
  );
}

function lastName(node: Call["callee"]): string | undefined {
  if (node.type === "Identifier") return node.name;
  if (node.type !== "MemberExpression" || node.computed) return undefined;
  return node.property.type === "Identifier" ? node.property.name : undefined;
}

function titleOf(argument: Call["arguments"][number] | undefined) {
  if (argument?.type === "StringLiteral") return argument.value;
  if (argument?.type === "TemplateLiteral" && argument.quasis.length === 1)
    return argument.quasis[0]?.value.cooked;
  return undefined;
}
