import { type ParseResult, parse } from "@babel/parser";
import type { Offsets } from "../markdown/parse.ts";

type Program = ParseResult["program"];
type Statement = Program["body"][number];
type Expression = Extract<
  Statement,
  { type: "ExpressionStatement" }
>["expression"];
type Call = Extract<Expression, { type: "CallExpression" }>;

export type TestCall = {
  title: string;
  text: string;
  sharedCode: () => string[];
};

export type TestFile =
  | {
      ok: true;
      hasSyntaxErrors: boolean;
      tests: TestCall[];
      statements: Offsets[];
    }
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
    tests: [...testCalls(parsed.program, [])].map((test) => ({
      title: test.title,
      text: textIn(source, test.call),
      sharedCode: () => sharedCode(source, parsed.program, test),
    })),
    statements: parsed.program.body.map(offsetsOf),
  };
}

type PlacedTest = { title: string; call: Call; blockCode: Statement[] };

function* testCalls(
  node: object,
  blockCode: Statement[],
): Generator<PlacedTest> {
  let around = blockCode;
  if (isCall(node)) {
    const title = titleOf(node.arguments[0]);
    if (callsTest(node.callee) && typeof title === "string")
      yield { title, call: node, blockCode };
    around = [
      ...blockCode,
      ...callbackStatements(node).filter(
        (statement) =>
          declaredNames(statement).length > 0 || !registersTests(statement),
      ),
    ];
  }
  for (const child of childrenOf(node)) yield* testCalls(child, around);
}

function sharedCode(
  source: string,
  program: Program,
  { call, blockCode }: PlacedTest,
): string[] {
  const fileSetup = program.body.filter(
    (statement) =>
      declaredNames(statement).length === 0 && !registersTests(statement),
  );
  const around = [...fileSetup, ...blockCode];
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
  const { start, end } = offsetsOf(node);
  return source.slice(start, end);
}

function offsetsOf(node: Statement | Call): Offsets {
  return { start: node.start ?? 0, end: node.end ?? 0 };
}

function* namesUsedIn(node: object): Generator<string> {
  if (isIdentifier(node)) yield node.name;
  const isComputed = "computed" in node && node.computed;
  for (const child of childrenOf(node, isComputed ? [] : ["key", "property"]))
    yield* namesUsedIn(child);
}

function declaredNames(statement: Statement): string[] {
  if (statement.type === "ImportDeclaration")
    return statement.specifiers.map(({ local }) => local.name);
  const declaration =
    "declaration" in statement && statement.declaration
      ? statement.declaration
      : statement;
  if (declaration.type === "VariableDeclaration")
    return declaration.declarations.flatMap(({ id }) => [...namesBoundIn(id)]);
  return "id" in declaration && declaration.id
    ? [...namesBoundIn(declaration.id)]
    : [];
}

function* namesBoundIn(pattern: object): Generator<string> {
  if (isIdentifier(pattern)) yield pattern.name;
  for (const child of childrenOf(pattern, ["key", "right", "typeAnnotation"]))
    yield* namesBoundIn(child);
}

function registersTests(node: object): boolean {
  if (isCall(node) && (callsTest(node.callee) || callsDescribe(node.callee)))
    return true;
  return childrenOf(node).some(registersTests);
}

function callbackStatements(call: Call): Statement[] {
  return call.arguments.flatMap((argument) =>
    "body" in argument && argument.body.type === "BlockStatement"
      ? argument.body.body
      : [],
  );
}

function childrenOf(node: object, skipped: string[] = []): object[] {
  return Object.entries(node)
    .filter(([field]) => !skipped.includes(field))
    .map(([, child]) => child)
    .filter((child) => typeof child === "object" && child !== null);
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
  const names = [
    lastName(callee),
    callee.type === "MemberExpression" ? lastName(callee.object) : undefined,
  ];
  return names.some((name) => name === "describe" || name === "suite");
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
