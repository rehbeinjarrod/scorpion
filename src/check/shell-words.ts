export type UnexpandedWord = string;

export function findCommandsAtAnyDepth(source: string): UnexpandedWord[][] {
  const reader = new Reader(source);
  reader.readAll();
  return reader.commands;
}

type Heredoc = { delimiter: string; stripTabs: boolean };

class Reader {
  readonly commands: UnexpandedWord[][] = [];
  readonly #source: string;
  #at = 0;
  #heredocsAwaitingBodies: Heredoc[] = [];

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

  #take(pattern: RegExp): string {
    const atCursor = new RegExp(pattern, `${pattern.flags}y`);
    atCursor.lastIndex = this.#at;
    const match = atCursor.exec(this.#source)?.[0] ?? "";
    this.#at += match.length;
    return match;
  }

  #skip(pattern: RegExp): boolean {
    return this.#take(pattern) !== "";
  }

  /** In arithmetic `<<` is a shift, not a heredoc. */
  #readList(arithmetic: boolean): void {
    let words: UnexpandedWord[] = [];
    const endCommand = () => {
      if (words.length > 0) this.commands.push(words);
      words = [];
    };
    while (this.#at < this.#source.length) {
      if (this.#skip(/[ \t\r]|\\\n|#[^\n]*/)) continue;
      if (this.#skip(/\n/)) {
        endCommand();
        this.#skipHeredocBodies();
      } else if (this.#skip(/\)/)) {
        break;
      } else if (this.#skip(/\(/)) {
        endCommand();
        this.#readList(arithmetic || this.#sees("("));
      } else if (this.#skip(/[<>]\(/)) {
        this.#readList(false);
      } else if (!arithmetic && this.#skip(/\d*<<(?!<)/)) {
        const stripTabs = this.#skip(/-/);
        this.#heredocsAwaitingBodies.push({
          delimiter: this.#readTarget(),
          stripTabs,
        });
      } else if (this.#skip(/(?:\d+|&)?(?:<<<|<<|>>|<&|>&|<>|>\||<|>)/)) {
        this.#readTarget();
      } else if (this.#skip(/[;&|]/)) {
        endCommand();
      } else {
        words.push(this.#readWord());
      }
    }
    endCommand();
  }

  #readTarget(): UnexpandedWord {
    this.#take(/(?:[ \t]|\\\n)+/);
    return this.#readWord();
  }

  #skipHeredocBodies(): void {
    for (const { delimiter, stripTabs } of this.#heredocsAwaitingBodies)
      while (this.#at < this.#source.length) {
        const line = this.#take(/[^\n]*/);
        this.#at++;
        if ((stripTabs ? line.replace(/^\t+/, "") : line) === delimiter) break;
      }
    this.#heredocsAwaitingBodies = [];
  }

  #readWord(): UnexpandedWord {
    let word = "";
    while (
      this.#at < this.#source.length &&
      !/[ \t\r\n;&|<>()]/.test(this.#source.charAt(this.#at))
    ) {
      if (this.#skip(/'/)) {
        word += this.#take(/[^']*/);
        this.#at++;
      } else if (this.#skip(/\$'/)) {
        word += this.#take(/(?:[^'\\]|\\.)*/s).replace(/\\(.)/gs, "$1");
        this.#at++;
      } else if (this.#skip(/\$?"/)) {
        word += this.#readDoubleQuoted();
      } else if (this.#sees("${")) {
        word += this.#readParameter(false);
      } else if (!this.#readSubstitution()) {
        word += this.#readCharacter(/\\./s);
      }
    }
    return word;
  }

  #readDoubleQuoted(): UnexpandedWord {
    let text = "";
    while (this.#at < this.#source.length && !this.#skip(/"/))
      if (this.#sees("${")) text += this.#readParameter(true);
      else if (!this.#readSubstitution())
        text += this.#readCharacter(/\\[$`"\\\n]/);
    return text;
  }

  #readParameter(inDoubleQuotes: boolean): UnexpandedWord {
    const start = this.#at;
    const expandsSingleQuoted = inDoubleQuotes && this.#seesParameterDefault();
    this.#take(/\$\{/);
    while (this.#at < this.#source.length && !this.#sees("}")) {
      if (this.#skip(/"/)) this.#readDoubleQuoted();
      else if (this.#skip(/'/)) {
        const quoted = this.#take(/[^']*/);
        this.#at++;
        if (expandsSingleQuoted) this.#findSubstitutionsIn(quoted);
      } else if (this.#sees("${")) this.#readParameter(inDoubleQuotes);
      else if (!this.#readSubstitution()) this.#readCharacter(/\\./s);
    }
    this.#at++;
    return this.#source.slice(start, this.#at);
  }

  #seesParameterDefault(): boolean {
    return /^\$\{[!#]?(?:\w+|\W)(?:\[[^\]]*\])?:?[-=?+]/.test(
      this.#source.slice(this.#at),
    );
  }

  #findSubstitutionsIn(text: string): void {
    const reader = new Reader(text);
    while (reader.#at < text.length) reader.#readDoubleQuoted();
    this.commands.push(...reader.commands);
  }

  #readCharacter(escapes: RegExp): string {
    const escaped = this.#take(escapes);
    if (escaped === "") return this.#source.charAt(this.#at++);
    return escaped === "\\\n" ? "" : escaped.slice(1);
  }

  #readSubstitution(): boolean {
    if (this.#skip(/\$\(/)) {
      this.#readList(this.#sees("("));
      return true;
    }
    if (!this.#skip(/`/)) return false;
    const inner = this.#take(/(?:[^`\\]|\\.)*/s);
    this.#at++;
    this.commands.push(
      ...findCommandsAtAnyDepth(inner.replace(/\\([$`\\])/g, "$1")),
    );
    return true;
  }
}
