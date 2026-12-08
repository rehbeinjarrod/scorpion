/**
 * The titles a test file declares: each string literal passed first to a
 * `test(` or `it(` call, a subtest's `t.test(` included. A static read of the
 * source, so nothing is run; it skips comments, strings and regular expressions
 * so a title in any of them doesn't count. A template literal counts only when
 * it has no `${…}`.
 */
export function testTitles(source: string): Set<string> {
  const titles = new Set<string>();
  /**
   * The last significant character, to tell a regex from a division, and the
   * one before it, to tell `t.test(` from `/re/.test(`. A name stands as "a",
   * and so do a regex's flags, so `/re/i.test(` counts as a test call.
   */
  let previous = "";
  let beforePrevious = "";
  let at = 0;
  /** Moves past what a sticky pattern matches here, and returns it. */
  const take = (pattern: RegExp): string => {
    pattern.lastIndex = at;
    const text = pattern.exec(source)?.[0] ?? "";
    at += text.length;
    return text;
  };
  while (at < source.length) {
    if (take(blank)) continue;
    let current = source.charAt(at);
    const word = take(/[\w$]+/y);
    if (word) {
      const isCall =
        (word === "it" && previous !== ".") ||
        (word === "test" && (previous !== "." || beforePrevious === "a"));
      const title = isCall ? titleAt(source, at) : undefined;
      if (title !== undefined) titles.add(title);
      // After a keyword such as `return`, a `/` opens a regex.
      current = regexKeywords.has(word) ? "(" : "a";
    } else if (
      !take(stringLiteral) &&
      !(beforeRegex.includes(previous) && take(regexLiteral))
    ) {
      at++;
    }
    beforePrevious = previous;
    previous = current;
  }
  return titles;
}

/** Whitespace and comments. */
const blank = /(?:\s|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))+/y;

/** A string or template literal; one left open ends with its line or the file. */
const stringLiteral =
  /"(?:\\[\s\S]|[^\\\n"])*"?|'(?:\\[\s\S]|[^\\\n'])*'?|`(?:\\[\s\S]|[^\\`])*`?/y;

/** A regular expression without its flags, in which a class may hold a `/`. */
const regexLiteral =
  /\/(?:\\[\s\S]|\[(?:\\[\s\S]|[^\\\n\]])*\]?|[^\\\n/[])*\/?/y;

/**
 * The characters a regular expression can follow. It can also start the file,
 * where the previous character is "", which every string includes.
 */
const beforeRegex = "(,=:[!&|?{};+-*%<>~^";

/** Keywords a regular expression can follow. */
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

/** `(` and a string literal, or a template literal with no substitution. */
const titleArgument =
  /\s*\(\s*(?:"((?:\\[\s\S]|[^\\\n"])*)"|'((?:\\[\s\S]|[^\\\n'])*)'|`((?:\\[\s\S]|\$(?!\{)|[^\\`$])*)`)/y;

/** The title when `(` and a static string literal follow `start`. */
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

/** The text an escape stands for, given its code point in hex if it has one. */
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
