type Token =
  | { kind: "file-start" }
  | { kind: "name" }
  | { kind: "keyword-before-regex" }
  | { kind: "literal" }
  | { kind: "punctuator"; text: string };

export function testTitles(source: string): Set<string> {
  const titles = new Set<string>();
  let previous: Token = { kind: "file-start" };
  let beforePrevious: Token = { kind: "file-start" };
  let at = 0;
  const take = (pattern: RegExp): string => {
    pattern.lastIndex = at;
    const text = pattern.exec(source)?.[0] ?? "";
    at += text.length;
    return text;
  };
  while (at < source.length) {
    if (take(blank)) continue;
    let current: Token;
    const word = take(/[\w$]+/y);
    if (word) {
      const afterDot = previous.kind === "punctuator" && previous.text === ".";
      const isCall =
        (word === "it" && !afterDot) ||
        (word === "test" && (!afterDot || beforePrevious.kind === "name"));
      const title = isCall ? titleAt(source, at) : undefined;
      if (title !== undefined) titles.add(title);
      current = regexKeywords.has(word)
        ? { kind: "keyword-before-regex" }
        : { kind: "name" };
    } else if (
      take(stringLiteral) ||
      (regexCanFollow(previous) && take(regexLiteral))
    ) {
      current = { kind: "literal" };
    } else {
      current = { kind: "punctuator", text: source.charAt(at) };
      at++;
    }
    beforePrevious = previous;
    previous = current;
  }
  return titles;
}

function regexCanFollow(token: Token): boolean {
  if (token.kind === "punctuator")
    return punctuatorsBeforeRegex.includes(token.text);
  return token.kind === "file-start" || token.kind === "keyword-before-regex";
}

const blank = /(?:\s|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))+/y;

const stringLiteral =
  /"(?:\\[\s\S]|[^\\\n"])*"?|'(?:\\[\s\S]|[^\\\n'])*'?|`(?:\\[\s\S]|[^\\`])*`?/y;

const regexLiteral =
  /\/(?:\\[\s\S]|\[(?:\\[\s\S]|[^\\\n\]])*\]?|[^\\\n/[])*(?:\/[a-z]*)?/y;

const punctuatorsBeforeRegex = "(,=:[!&|?{};+-*%<>~^";

const regexKeywords = new Set([
  "return",
  "typeof",
  "instanceof",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "case",
  "do",
  "else",
  "yield",
  "await",
]);

const titleArgument =
  /\s*\(\s*(?:"((?:\\[\s\S]|[^\\\n"])*)"|'((?:\\[\s\S]|[^\\\n'])*)'|`((?:\\[\s\S]|\$(?!\{)|[^\\`$])*)`)/y;

function titleAt(source: string, start: number): string | undefined {
  titleArgument.lastIndex = start;
  const match = titleArgument.exec(source);
  const written = match?.slice(1).find((text) => text !== undefined);
  return written?.replace(escapes, decodeEscape);
}

const escapes =
  /\\(?:u\{([\da-fA-F]+)\}|u([\da-fA-F]{4})|x([\da-fA-F]{2})|[\s\S])/g;

const simpleEscapes: Record<string, string> = {
  n: "\n",
  r: "\r",
  t: "\t",
  b: "\b",
  f: "\f",
  v: "\v",
  "0": "\0",
  "\n": "",
};

function decodeEscape(
  written: string,
  braced?: string,
  four?: string,
  two?: string,
): string {
  const hex = braced ?? four ?? two;
  if (hex !== undefined) return String.fromCodePoint(Number.parseInt(hex, 16));
  const char = written.slice(1);
  return simpleEscapes[char] ?? char;
}
