import type {
  CommentNode,
  DocumentNode,
  EntryNode,
  ObjectNode,
  ScalarNode,
  SequenceNode,
  ValueNode,
} from "./ast.js";

type Punctuation = "{" | "}";

type TokenType = Punctuation | "bare" | "comment" | "eof" | "string";

interface Token {
  type: TokenType;
  raw: string;
  start: number;
  end: number;
  line: number;
}

interface SyntaxErrorLocation {
  start: {
    line: number;
    column: number;
  };
}

const punctuation = new Set<Punctuation>(["{", "}"]);

class Kv1SyntaxError extends SyntaxError {
  loc: SyntaxErrorLocation;

  constructor(message: string, source: string, offset: number) {
    const before = source.slice(0, offset);
    const lines = before.split(/\r\n|\n|\r/u);
    const line = lines.length;
    const finalLine = lines.at(-1) ?? "";
    const column = finalLine.length + 1;

    super(`${message} (${line}:${column})`);

    this.name = "Kv1SyntaxError";
    this.loc = {
      start: {
        line,
        column,
      },
    };
  }
}

class Lexer {
  private readonly source: string;

  private offset = 0;

  private line = 1;

  private peeked: Token | null = null;

  constructor(source: string) {
    this.source = source;
  }

  peek(): Token {
    this.peeked ??= this.readToken();

    return this.peeked;
  }

  next(): Token {
    const token = this.peek();

    this.peeked = null;

    return token;
  }

  private readToken(): Token {
    this.skipWhitespace();

    const start = this.offset;
    const line = this.line;

    if (start >= this.source.length) {
      return this.token("eof", "", start, start, line);
    }

    if (this.source.startsWith("//", start)) {
      return this.readLineComment(start, line);
    }

    if (this.source.startsWith("/*", start)) {
      return this.readBlockComment(start, line);
    }

    const character = this.source[start] ?? "";

    if (character === '"') {
      return this.readString(start, line);
    }

    if (punctuation.has(character as Punctuation)) {
      this.offset += 1;

      return this.token(character as Punctuation, character, start, this.offset, line);
    }

    return this.readBareToken(start, line);
  }

  private skipWhitespace(): void {
    while (this.offset < this.source.length) {
      const character = this.source[this.offset] ?? "";

      if (!/\s/u.test(character)) {
        break;
      }

      this.advance(character);
    }
  }

  private readLineComment(start: number, line: number): Token {
    while (this.offset < this.source.length) {
      const character = this.source[this.offset] ?? "";

      if (character === "\n" || character === "\r") {
        break;
      }

      this.offset += 1;
    }

    const raw = this.source.slice(start, this.offset).trimEnd();

    return this.token("comment", raw, start, this.offset, line);
  }

  private readBlockComment(start: number, line: number): Token {
    const endMarker = this.source.indexOf("*/", start + 2);

    if (endMarker === -1) {
      throw new Kv1SyntaxError("Unterminated block comment", this.source, start);
    }

    const end = endMarker + 2;

    this.advanceRange(end);

    const raw = this.source.slice(start, end);

    return this.token("comment", raw, start, end, line);
  }

  private readString(start: number, line: number): Token {
    this.offset += 1;

    let escaped = false;

    while (this.offset < this.source.length) {
      const character = this.source[this.offset] ?? "";

      if (!escaped && character === '"') {
        this.offset += 1;

        const raw = this.source.slice(start, this.offset);

        return this.token("string", raw, start, this.offset, line);
      }

      if (character === "\n" || character === "\r") {
        throw new Kv1SyntaxError("Unterminated string", this.source, start);
      }

      escaped = !escaped && character === "\\";

      this.offset += 1;
    }

    throw new Kv1SyntaxError("Unterminated string", this.source, start);
  }

  private readBareToken(start: number, line: number): Token {
    while (this.offset < this.source.length) {
      const character = this.source[this.offset] ?? "";

      if (/\s/u.test(character) || punctuation.has(character as Punctuation)) {
        break;
      }

      if (this.source.startsWith("//", this.offset)) {
        break;
      }

      if (this.source.startsWith("/*", this.offset)) {
        break;
      }

      this.offset += 1;
    }

    if (this.offset === start) {
      const character = this.source[start];

      throw new Kv1SyntaxError(
        `Unexpected character ${JSON.stringify(character)}`,
        this.source,
        start,
      );
    }

    const raw = this.source.slice(start, this.offset);

    return this.token("bare", raw, start, this.offset, line);
  }

  private advanceRange(end: number): void {
    while (this.offset < end) {
      const character = this.source[this.offset] ?? "";

      this.advance(character);
    }
  }

  private advance(character: string): void {
    if (character === "\n") {
      this.line += 1;
    }

    this.offset += 1;
  }

  private token(type: TokenType, raw: string, start: number, end: number, line: number): Token {
    return {
      type,
      raw,
      start,
      end,
      line,
    };
  }
}

class Parser {
  private readonly source: string;

  private readonly lexer: Lexer;

  constructor(source: string) {
    this.source = source;
    this.lexer = new Lexer(source);
  }

  parseDocument(): DocumentNode {
    const members = this.parseSequence("eof", 0);

    return {
      type: "Document",
      members,
      start: 0,
      end: this.source.length,
    };
  }

  private parseSequence(endType: "}" | "eof", containerStart: number): SequenceNode[] {
    const members: SequenceNode[] = [];

    while (this.lexer.peek().type !== endType) {
      const token = this.lexer.peek();

      if (token.type === "eof") {
        this.unexpected(token, endType);
      }

      if (token.type === "}") {
        this.unexpected(token, "a key");
      }

      if (token.type === "comment") {
        const comment = this.parseComment();

        this.pushSequenceNode(members, comment, containerStart);

        continue;
      }

      const entry = this.parseEntry();

      this.pushSequenceNode(members, entry, containerStart);
      this.attachSameLineComments(entry);
    }

    return members;
  }

  private parseEntry(): EntryNode {
    const key = this.parseScalar("a key");
    const value = this.parseValue();
    let condition: string | null = null;
    let end = value.end;
    const token = this.lexer.peek();
    const valueEndLine = this.lineAt(value.end);

    if (
      token.type === "bare" &&
      token.line === valueEndLine &&
      token.raw.startsWith("[") &&
      token.raw.endsWith("]")
    ) {
      const conditionToken = this.lexer.next();

      condition = conditionToken.raw;
      end = conditionToken.end;
    }

    return {
      type: "Entry",
      key,
      value,
      condition,
      trailingComments: [],
      start: key.start,
      end,
    };
  }

  private parseValue(): ValueNode {
    if (this.lexer.peek().type === "{") {
      return this.parseObject();
    }

    return this.parseScalar("a value or {");
  }

  private parseObject(): ObjectNode {
    const open = this.expect("{");
    const members = this.parseSequence("}", open.end);
    const close = this.expect("}");

    return {
      type: "Object",
      members,
      start: open.start,
      end: close.end,
    };
  }

  private parseScalar(expected: string): ScalarNode {
    const token = this.lexer.next();

    if (token.type !== "bare" && token.type !== "string") {
      this.unexpected(token, expected);
    }

    return {
      type: "Scalar",
      raw: token.raw,
      start: token.start,
      end: token.end,
    };
  }

  private parseComment(): CommentNode {
    const token = this.lexer.next();

    return {
      type: "Comment",
      raw: token.raw,
      start: token.start,
      end: token.end,
    };
  }

  private attachSameLineComments(node: EntryNode): void {
    while (this.lexer.peek().type === "comment") {
      const comment = this.lexer.peek();
      const endLine = this.lineAt(node.end);

      if (comment.line !== endLine) {
        break;
      }

      const parsedComment = this.parseComment();

      node.trailingComments.push(parsedComment);
      node.end = parsedComment.end;
    }
  }

  private pushSequenceNode(
    nodes: SequenceNode[],
    node: SequenceNode,
    containerStart: number,
  ): void {
    const finalNode = nodes.at(-1);
    const previousEnd = finalNode === undefined ? containerStart : finalNode.end;
    const whitespace = this.source.slice(previousEnd, node.start);

    node.hasBlankLineBefore = /(?:\r\n|\n|\r)[\t ]*(?:\r\n|\n|\r)/u.test(whitespace);

    nodes.push(node);
  }

  private lineAt(offset: number): number {
    const before = this.source.slice(0, offset);

    return before.split(/\r\n|\n|\r/u).length;
  }

  private expect(type: TokenType): Token {
    const token = this.lexer.next();

    if (token.type !== type) {
      this.unexpected(token, type);
    }

    return token;
  }

  private unexpected(token: Token, expected: string): never {
    const found = token.type === "eof" ? "end of file" : token.raw;

    throw new Kv1SyntaxError(
      `Expected ${expected}, but found ${JSON.stringify(found)}`,
      this.source,
      token.start,
    );
  }
}

export function parse(source: string): DocumentNode {
  const parser = new Parser(source);

  return parser.parseDocument();
}
