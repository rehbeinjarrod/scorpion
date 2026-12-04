/**
 * The titles a test file declares: each string literal passed first to a
 * `test(` or `it(` call, a subtest's `t.test(` included. A static read of the source, so nothing is run; it
 * skips comments, strings and regular expressions so a title in any of them
 * doesn't count. A template literal counts only when it has no `${…}`.
 */
export function testTitles(source: string): Set<string> {
  const titles = new Set<string>();
  /**
   * The last significant character, to tell a regex from a division, and the
   * one before it, to tell `t.test(` from `/re/.test(`. A name stands as "a".
   */
  let previous = "";
  let beforePrevious = "";
  const advance = (to: string) => {
    beforePrevious = previous;
    previous = to;
  };
  let i = 0;
  while (i < source.length) {
    const char = source[i] as string;
    const next = source[i + 1];
    if (/\s/.test(char)) {
      i++;
    } else if (char === "/" && next === "/") {
      const end = source.indexOf("\n", i);
      i = end === -1 ? source.length : end;
    } else if (char === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      i = end === -1 ? source.length : end + 2;
    } else if (char === '"' || char === "'" || char === "`") {
      i = readString(source, i).end;
      advance(char);
    } else if (char === "/" && startsRegex(previous)) {
      i = skipRegex(source, i);
      advance("/");
    } else if (isIdentifierChar(char)) {
      let end = i;
      while (end < source.length && isIdentifierChar(source[end] as string))
        end++;
      const word = source.slice(i, end);
      const isCall =
        (word === "it" && previous !== ".") ||
        (word === "test" && (previous !== "." || beforePrevious === "a"));
      if (isCall) {
        const title = calledWithString(source, end);
        if (title !== undefined) titles.add(title);
      }
      i = end;
      // After a keyword such as `return`, a `/` opens a regex.
      advance(regexKeywords.has(word) ? "(" : "a");
    } else {
      i++;
      advance(char);
    }
  }
  return titles;
}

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

/** The title when `(` and a static string literal follow `start`. */
function calledWithString(source: string, start: number): string | undefined {
  const match = /^\s*\(\s*/.exec(source.slice(start));
  if (match === null) return undefined;
  const quote = start + match[0].length;
  if (!['"', "'", "`"].includes(source[quote] as string)) return undefined;
  return readString(source, quote).value;
}

/**
 * Reads the string literal opening at `start`. `value` is its text, unset for
 * a template literal with a substitution, whose value isn't static.
 */
function readString(
  source: string,
  start: number,
): { end: number; value: string | undefined } {
  const quote = source[start];
  let value = "";
  let isStatic = true;
  let i = start + 1;
  while (i < source.length) {
    const char = source[i] as string;
    if (char === quote)
      return { end: i + 1, value: isStatic ? value : undefined };
    if (char === "\\") {
      const [text, length] = readEscape(source, i + 1);
      value += text;
      i += 1 + length;
      continue;
    }
    if (quote !== "`" && char === "\n") break;
    if (quote === "`" && char === "$" && source[i + 1] === "{")
      isStatic = false;
    value += char;
    i++;
  }
  return { end: i, value: undefined };
}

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

/** The text an escape after a backslash stands for, and its length. */
function readEscape(source: string, at: number): [string, number] {
  const char = source[at] ?? "";
  const simple = simpleEscapes[char];
  if (simple !== undefined) return [simple, 1];
  const unicode = /^u(?:\{([0-9a-fA-F]+)\}|([0-9a-fA-F]{4}))/.exec(
    source.slice(at),
  );
  if (unicode !== null) {
    const code = Number.parseInt(unicode[1] ?? unicode[2] ?? "", 16);
    return [String.fromCodePoint(code), unicode[0].length];
  }
  const hex = /^x([0-9a-fA-F]{2})/.exec(source.slice(at));
  if (hex !== null) {
    return [String.fromCharCode(Number.parseInt(hex[1] ?? "", 16)), 3];
  }
  return [char, 1];
}

/** Whether a `/` after this character opens a regular expression. */
function startsRegex(previous: string): boolean {
  return previous === "" || "(,=:[!&|?{};+-*%<>~^".includes(previous);
}

/** The index just past the regular expression opening at `start`. */
function skipRegex(source: string, start: number): number {
  let inClass = false;
  let i = start + 1;
  while (i < source.length) {
    const char = source[i];
    if (char === "\\") i += 2;
    else if (char === "\n") return i;
    else {
      if (char === "[") inClass = true;
      else if (char === "]") inClass = false;
      else if (char === "/" && !inClass) return i + 1;
      i++;
    }
  }
  return i;
}

function isIdentifierChar(char: string): boolean {
  return /[\w$]/.test(char);
}
