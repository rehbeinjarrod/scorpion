import { type ParseResult, parse } from "@babel/parser";

type Program = ParseResult["program"];
type Statement = Program["body"][number];
type Expression = Extract<
  Statement,
  { type: "ExpressionStatement" }
>["expression"];
type Call = Extract<Expression, { type: "CallExpression" }>;

export type TestCall = {
  title: string;
  start: number;
  end: number;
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
    tests: [...testCalls(parsed.program)],
  };
}

function* testCalls(node: object): Generator<TestCall> {
  if (isCall(node) && callsTest(node.callee)) {
    const title = titleOf(node.arguments[0]);
    if (typeof title === "string")
      yield { title, start: node.start, end: node.end };
  }
  for (const child of Object.values(node)) {
    if (typeof child === "object" && child !== null) yield* testCalls(child);
  }
}

function isCall(node: object): node is Call & { start: number; end: number } {
  return "type" in node && node.type === "CallExpression";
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
