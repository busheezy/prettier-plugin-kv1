import type {
    ArrayItemNode,
    ArrayMemberNode,
    ArrayNode,
    CommentNode,
    DocumentNode,
    EntryNode,
    HeaderNode,
    LiteralNode,
    ObjectMemberNode,
    ObjectNode,
    SequenceNode,
    StringNode,
    TrailingCommentNode,
    TypedValueNode,
    ValueNode,
} from "./ast.js";

type Punctuation = "{" | "}" | "[" | "]" | "=" | "," | ":";

type TokenType =
    | Punctuation
    | "bare"
    | "comment"
    | "eof"
    | "header"
    | "string";

interface Token
{
    type: TokenType;
    raw: string;
    start: number;
    end: number;
    line: number;
    endLine: number;
    multiline: boolean;
}

interface SyntaxErrorLocation
{
    start: {
        line: number;
        column: number;
    };
}

const punctuation = new Set<Punctuation>(["{", "}", "[", "]", "=", ",", ":"]);

class Kv3SyntaxError extends SyntaxError
{
    loc: SyntaxErrorLocation;

    constructor(message: string, source: string, offset: number)
    {
        const before = source.slice(0, offset);
        const lines = before.split(/\r\n|\n|\r/u);
        const line = lines.length;
        const finalLine = lines.at(-1) ?? "";
        const column = finalLine.length + 1;

        super(`${message} (${line}:${column})`);

        this.name = "Kv3SyntaxError";
        this.loc = {
            start: {
                line,
                column,
            },
        };
    }
}

class Lexer
{
    private readonly source: string;

    private offset = 0;

    private line = 1;

    private peeked: Token | null = null;

    constructor(source: string)
    {
        this.source = source;
    }

    peek(): Token
    {
        if (this.peeked === null)
        {
            this.peeked = this.readToken();
        }

        return this.peeked;
    }

    next(): Token
    {
        const token = this.peek();

        this.peeked = null;

        return token;
    }

    private readToken(): Token
    {
        this.skipWhitespace();

        const start = this.offset;
        const line = this.line;

        if (start >= this.source.length)
        {
            return this.token("eof", "", start, start, line);
        }

        if (this.source.startsWith("<!--", start))
        {
            return this.readHeader(start, line);
        }

        if (this.source.startsWith("//", start))
        {
            return this.readLineComment(start, line);
        }

        if (this.source.startsWith("/*", start))
        {
            return this.readBlockComment(start, line);
        }

        if (this.source.startsWith('\"\"\"', start))
        {
            return this.readMultilineString(start, line);
        }

        const character = this.source[start] ?? "";

        if (character === '"')
        {
            return this.readString(start, line);
        }

        if (punctuation.has(character as Punctuation))
        {
            this.offset += 1;

            return this.token(
                character as Punctuation,
                character,
                start,
                this.offset,
                line,
            );
        }

        return this.readBareToken(start, line);
    }

    private skipWhitespace(): void
    {
        while (this.offset < this.source.length)
        {
            const character = this.source[this.offset] ?? "";

            if (!/\s/u.test(character))
            {
                break;
            }

            this.advance(character);
        }
    }

    private readHeader(start: number, line: number): Token
    {
        const endMarker = this.source.indexOf("-->", start + 4);

        if (endMarker === -1)
        {
            throw new Kv3SyntaxError("Unterminated KV3 header", this.source, start);
        }

        const end = endMarker + 3;

        this.advanceRange(end);

        const raw = this.source.slice(start, end);

        return this.token("header", raw, start, end, line);
    }

    private readLineComment(start: number, line: number): Token
    {
        while (this.offset < this.source.length)
        {
            const character = this.source[this.offset] ?? "";

            if (character === "\n" || character === "\r")
            {
                break;
            }

            this.offset += 1;
        }

        const raw = this.source.slice(start, this.offset).trimEnd();

        return this.token("comment", raw, start, this.offset, line);
    }

    private readBlockComment(start: number, line: number): Token
    {
        const endMarker = this.source.indexOf("*/", start + 2);

        if (endMarker === -1)
        {
            throw new Kv3SyntaxError("Unterminated block comment", this.source, start);
        }

        const end = endMarker + 2;

        this.advanceRange(end);

        const raw = this.source.slice(start, end);

        return this.token("comment", raw, start, end, line);
    }

    private readMultilineString(start: number, line: number): Token
    {
        const endMarker = this.source.indexOf('\"\"\"', start + 3);

        if (endMarker === -1)
        {
            throw new Kv3SyntaxError(
                "Unterminated multiline string",
                this.source,
                start,
            );
        }

        const end = endMarker + 3;

        this.advanceRange(end);

        const raw = this.source.slice(start, end);

        return this.token("string", raw, start, end, line, true);
    }

    private readString(start: number, line: number): Token
    {
        this.offset += 1;

        let escaped = false;

        while (this.offset < this.source.length)
        {
            const character = this.source[this.offset] ?? "";

            if (!escaped && character === '"')
            {
                this.offset += 1;

                const raw = this.source.slice(start, this.offset);

                return this.token("string", raw, start, this.offset, line, false);
            }

            if (!escaped && (character === "\n" || character === "\r"))
            {
                throw new Kv3SyntaxError("Unterminated string", this.source, start);
            }

            if (!escaped && character === "\\")
            {
                escaped = true;
            }
            else
            {
                escaped = false;
            }

            this.offset += 1;
        }

        throw new Kv3SyntaxError("Unterminated string", this.source, start);
    }

    private readBareToken(start: number, line: number): Token
    {
        while (this.offset < this.source.length)
        {
            const character = this.source[this.offset] ?? "";

            if (
                /\s/u.test(character)
                || punctuation.has(character as Punctuation)
            )
            {
                break;
            }

            if (
                this.source.startsWith("//", this.offset)
                || this.source.startsWith("/*", this.offset)
            )
            {
                break;
            }

            this.offset += 1;
        }

        if (this.offset === start)
        {
            throw new Kv3SyntaxError(
                `Unexpected character ${JSON.stringify(this.source[start])}`,
                this.source,
                start,
            );
        }

        const raw = this.source.slice(start, this.offset);

        return this.token("bare", raw, start, this.offset, line);
    }

    private advanceRange(end: number): void
    {
        while (this.offset < end)
        {
            this.advance(this.source[this.offset] ?? "");
        }
    }

    private advance(character: string): void
    {
        if (character === "\n")
        {
            this.line += 1;
        }

        this.offset += 1;
    }

    private token(
        type: TokenType,
        raw: string,
        start: number,
        end: number,
        line: number,
        multiline = false,
    ): Token
    {
        return {
            type,
            raw,
            start,
            end,
            line,
            endLine: this.line,
            multiline,
        };
    }
}

class Parser
{
    private readonly source: string;

    private readonly lexer: Lexer;

    constructor(source: string)
    {
        this.source = source;
        this.lexer = new Lexer(source);
    }

    parseDocument(): DocumentNode
    {
        const start = 0;
        let header: HeaderNode | null = null;

        if (this.lexer.peek().type === "header")
        {
            header = this.nodeFromToken("Header", this.lexer.next());
        }

        const leading = this.parseComments();
        const value = this.parseValue();
        const trailing = this.parseComments();
        const token = this.lexer.peek();

        if (token.type !== "eof")
        {
            this.unexpected(token, "end of file");
        }

        return {
            type: "Document",
            header,
            leading,
            value,
            trailing,
            start,
            end: this.source.length,
        };
    }

    private parseValue(): ValueNode
    {
        const token = this.lexer.peek();

        if (token.type === "{")
        {
            return this.parseObject();
        }

        if (token.type === "[")
        {
            return this.parseArray();
        }

        if (token.type !== "bare" && token.type !== "string")
        {
            this.unexpected(token, "a value");
        }

        const first = this.lexer.next();

        if (first.type === "bare" && this.lexer.peek().type === ":")
        {
            this.lexer.next();

            const value = this.parseValue();

            const typedValue: TypedValueNode = {
                type: "TypedValue",
                annotation: first.raw,
                value,
                start: first.start,
                end: value.end,
            };

            return typedValue;
        }

        const scalar: StringNode | LiteralNode = {
            type: first.type === "string" ? "String" : "Literal",
            raw: first.raw,
            multiline: first.multiline,
            start: first.start,
            end: first.end,
        };

        return scalar;
    }

    private parseObject(): ObjectNode
    {
        const open = this.expect("{");
        const members: ObjectMemberNode[] = [];

        while (this.lexer.peek().type !== "}")
        {
            const token = this.lexer.peek();

            if (token.type === "eof")
            {
                this.unexpected(token, "}");
            }

            if (token.type === "comment")
            {
                this.pushSequenceNode(members, this.parseComment(), open.end);

                continue;
            }

            this.pushSequenceNode(members, this.parseEntry(), open.end);
            const member = members.at(-1);

            if (member?.type === "Entry")
            {
                this.attachSameLineComments(member);
            }
        }

        const close = this.expect("}");

        return {
            type: "Object",
            members,
            start: open.start,
            end: close.end,
        };
    }

    private parseEntry(): EntryNode
    {
        const key = this.lexer.next();

        if (key.type !== "bare" && key.type !== "string")
        {
            this.unexpected(key, "an object key");
        }

        this.expect("=");

        const value = this.parseValue();

        return {
            type: "Entry",
            key: key.raw,
            value,
            trailingComments: [],
            start: key.start,
            end: value.end,
        };
    }

    private parseArray(): ArrayNode
    {
        const open = this.expect("[");
        const items: ArrayMemberNode[] = [];
        let trailingComma = false;

        while (this.lexer.peek().type !== "]")
        {
            const token = this.lexer.peek();

            if (token.type === "eof")
            {
                this.unexpected(token, "]");
            }

            if (token.type === "comment")
            {
                this.pushSequenceNode(items, this.parseComment(), open.end);

                continue;
            }

            const value = this.parseValue();
            const item: ArrayItemNode = {
                type: "ArrayItem",
                value,
                trailingComments: [],
                start: value.start,
                end: value.end,
            };

            this.pushSequenceNode(items, item, open.end);

            if (this.lexer.peek().type === ",")
            {
                this.lexer.next();
                trailingComma = this.lexer.peek().type === "]";
            }
            else if (this.lexer.peek().type !== "]")
            {
                this.unexpected(this.lexer.peek(), "a comma or ]");
            }

            this.attachSameLineComments(item);
        }

        const close = this.expect("]");

        return {
            type: "Array",
            items,
            trailingComma,
            start: open.start,
            end: close.end,
        };
    }

    private parseComments(): CommentNode[]
    {
        const comments: CommentNode[] = [];

        while (this.lexer.peek().type === "comment")
        {
            comments.push(this.parseComment());
        }

        return comments;
    }

    private parseComment(): CommentNode
    {
        const token = this.lexer.next();

        return {
            type: "Comment",
            raw: token.raw,
            start: token.start,
            end: token.end,
        };
    }

    private attachSameLineComments(node: TrailingCommentNode): void
    {
        while (this.lexer.peek().type === "comment")
        {
            const comment = this.lexer.peek();
            const endLine = this.lineAt(node.end);

            if (comment.line !== endLine)
            {
                break;
            }

            node.trailingComments.push(this.parseComment());
            node.end = comment.end;
        }
    }

    private pushSequenceNode<TNode extends SequenceNode>(
        nodes: TNode[],
        node: TNode,
        containerStart: number,
    ): void
    {
        const finalNode = nodes.at(-1);
        const previousEnd = finalNode === undefined ? containerStart : finalNode.end;
        const whitespace = this.source.slice(previousEnd, node.start);

        node.hasBlankLineBefore = /(?:\r\n|\n|\r)[\t ]*(?:\r\n|\n|\r)/u.test(
            whitespace,
        );

        nodes.push(node);
    }

    private lineAt(offset: number): number
    {
        const before = this.source.slice(0, offset);

        return before.split("\n").length;
    }

    private expect(type: TokenType): Token
    {
        const token = this.lexer.next();

        if (token.type !== type)
        {
            this.unexpected(token, type);
        }

        return token;
    }

    private unexpected(token: Token, expected: string): never
    {
        const found = token.type === "eof" ? "end of file" : token.raw;

        throw new Kv3SyntaxError(
            `Expected ${expected}, but found ${JSON.stringify(found)}`,
            this.source,
            token.start,
        );
    }

    private nodeFromToken(type: "Header", token: Token): HeaderNode
    {
        return {
            type,
            raw: token.raw,
            start: token.start,
            end: token.end,
        };
    }
}

export function parse(source: string): DocumentNode
{
    const parser = new Parser(source);

    return parser.parseDocument();
}
