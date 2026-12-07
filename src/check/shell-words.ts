/**
 * Splits a Bash command into its simple commands, each a list of words with
 * their quotes removed. Commands in subshells and substitutions are listed
 * too. Comments, redirections and heredoc bodies are left out, and nothing is
 * expanded: a variable stays as written, and a substitution adds no text.
 *
 * It reads enough of the shell's grammar to find words, not to validate it, so
 * broken syntax still gives a result.
 */
export function simpleCommands(source: string): string[][] {
  const reader = new Reader(source);
  reader.readAll();
  return reader.commands;
}

type Heredoc = { delimiter: string; stripTabs: boolean };

class Reader {
  readonly commands: string[][] = [];
  readonly #source: string;
  #at = 0;
  /** Heredocs whose bodies start after the next newline. */
  #heredocs: Heredoc[] = [];

  constructor(source: string) {
    this.#source = source;
  }

  readAll(): void {
    // A stray `)`, such as a case pattern's, ends a list but not the source.
    while (this.#at < this.#source.length) this.#readList(false);
  }

  #sees(text: string): boolean {
    return this.#source.startsWith(text, this.#at);
  }

  /** Moves past the pattern, which must be sticky, and returns its match. */
  #take(pattern: RegExp): string | undefined {
    pattern.lastIndex = this.#at;
    const match = pattern.exec(this.#source)?.[0];
    if (match !== undefined) this.#at += match.length;
    return match;
  }

  /**
   * Reads commands up to and past the `)` that closes them, or to the end. In
   * arithmetic `<<` is a shift, not a heredoc.
   */
  #readList(arithmetic: boolean): void {
    let words: string[] = [];
    const endCommand = () => {
      if (words.length > 0) this.commands.push(words);
      words = [];
    };
    while (this.#at < this.#source.length) {
      if (this.#take(/(?:[ \t\r]|\\\n)+|#[^\n]*/y) !== undefined) continue;
      if (this.#take(/\n/y) !== undefined) {
        endCommand();
        this.#skipHeredocBodies();
      } else if (this.#take(/\)/y) !== undefined) {
        break;
      } else if (this.#take(/\(/y) !== undefined) {
        endCommand();
        this.#readList(arithmetic || this.#sees("("));
      } else if (this.#take(/[<>]\(/y) !== undefined) {
        this.#readList(false);
      } else if (!arithmetic && this.#take(/\d*<<(?!<)/y) !== undefined) {
        const stripTabs = this.#take(/-/y) !== undefined;
        this.#heredocs.push({ delimiter: this.#readTarget(), stripTabs });
      } else if (
        this.#take(/(?:\d+|&)?(?:<<<|<<|>>|<&|>&|<>|>\||<|>)/y) !== undefined
      ) {
        this.#readTarget();
      } else if (this.#take(/[;&|]/y) !== undefined) {
        endCommand();
      } else {
        words.push(this.#readWord());
      }
    }
    endCommand();
  }

  /** Reads the word a redirection names, if one follows. */
  #readTarget(): string {
    this.#take(/(?:[ \t]|\\\n)+/y);
    return this.#readWord();
  }

  #skipHeredocBodies(): void {
    for (const { delimiter, stripTabs } of this.#heredocs)
      while (this.#at < this.#source.length) {
        const line = this.#take(/[^\n]*/y) ?? "";
        this.#at++;
        if ((stripTabs ? line.replace(/^\t+/, "") : line) === delimiter) break;
      }
    this.#heredocs = [];
  }

  /** Reads to the next unquoted space or operator. */
  #readWord(): string {
    let word = "";
    while (
      this.#at < this.#source.length &&
      !/[ \t\r\n;&|<>()]/.test(this.#source.charAt(this.#at))
    ) {
      if (this.#take(/'/y) !== undefined) {
        word += this.#take(/[^']*/y) ?? "";
        this.#at++;
      } else if (this.#take(/\$'/y) !== undefined) {
        word += (this.#take(/(?:[^'\\]|\\[\s\S])*/y) ?? "").replace(
          /\\([\s\S])/g,
          "$1",
        );
        this.#at++;
      } else if (this.#take(/\$?"/y) !== undefined) {
        word += this.#readDoubleQuoted();
      } else if (this.#sees("${")) {
        word += this.#readParameter(false);
      } else if (!this.#readSubstitution()) {
        word += this.#readCharacter(/\\[\s\S]/y);
      }
    }
    return word;
  }

  /** Reads up to and past the closing `"`. */
  #readDoubleQuoted(): string {
    let text = "";
    while (this.#at < this.#source.length && this.#take(/"/y) === undefined)
      if (this.#sees("${")) text += this.#readParameter(true);
      else if (!this.#readSubstitution())
        text += this.#readCharacter(/\\[$`"\\\n]/y);
    return text;
  }

  /**
   * Reads a `${…}`, whose quotes nest inside the double quotes around it. Only
   * there, in a default such as `"${x:-it's}"`, is `'` an ordinary character.
   */
  #readParameter(inDoubleQuotes: boolean): string {
    let text = this.#take(/\$\{[!#]?\w*(?:\[[^\]]*\])?/y) ?? "";
    const plainQuote =
      inDoubleQuotes &&
      /^:?[-=?+]/.test(this.#source.slice(this.#at, this.#at + 2));
    while (this.#at < this.#source.length && !this.#sees("}")) {
      if (this.#take(/"/y) !== undefined) text += this.#readDoubleQuoted();
      else if (!plainQuote && this.#take(/'/y) !== undefined) {
        text += this.#take(/[^']*/y) ?? "";
        this.#at++;
      } else if (this.#sees("${")) text += this.#readParameter(inDoubleQuotes);
      else if (!this.#readSubstitution())
        text += this.#readCharacter(/\\[\s\S]/y);
    }
    this.#at++;
    return `${text}}`;
  }

  /** Reads one character, or an escape, whose backslash is dropped. */
  #readCharacter(escapes: RegExp): string {
    const escaped = this.#take(escapes);
    if (escaped === undefined) return this.#source.charAt(this.#at++);
    return escaped === "\\\n" ? "" : escaped.slice(1);
  }

  /** Reads the commands of a `$(…)` or backtick substitution, if one is next. */
  #readSubstitution(): boolean {
    if (this.#take(/\$\(/y) !== undefined) {
      this.#readList(this.#sees("("));
      return true;
    }
    if (this.#take(/`/y) === undefined) return false;
    const inner = this.#take(/(?:[^`\\]|\\[\s\S])*/y) ?? "";
    this.#at++;
    this.commands.push(...simpleCommands(inner.replace(/\\([$`\\])/g, "$1")));
    return true;
  }
}
