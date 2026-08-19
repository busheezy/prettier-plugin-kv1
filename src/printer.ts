import { doc } from "prettier";
import type { AstPath, Doc, Printer } from "prettier";

import type {
    AnyKv3Node,
    ArrayItemNode,
    ArrayNode,
    CommentNode,
    DocumentNode,
    EntryNode,
    ObjectNode,
    SequenceNode,
    TrailingCommentNode,
    TypedValueNode,
} from "./ast.js";

type PrintChild = Parameters<Printer<AnyKv3Node>["print"]>[2];

const {
    breakParent,
    group,
    hardline,
    ifBreak,
    indent,
    join,
    line,
    softline,
} = doc.builders;

function printTrailingComments(
    path: AstPath<AnyKv3Node>,
    print: PrintChild,
): Doc
{
    const node = path.node as TrailingCommentNode;

    if (node.trailingComments.length === 0)
    {
        return "";
    }

    const comments = path.map(print, "trailingComments");

    return [" ", join(" ", comments), breakParent];
}

function printSequence(nodes: SequenceNode[], documents: Doc[]): Doc
{
    if (nodes.length === 0)
    {
        return "";
    }

    const parts: Doc[] = [];

    for (let index = 0; index < documents.length; index += 1)
    {
        const node = nodes[index];
        const document = documents[index];

        if (node === undefined || document === undefined)
        {
            continue;
        }

        if (index > 0)
        {
            parts.push(hardline);

            if (node.hasBlankLineBefore)
            {
                parts.push(hardline);
            }
        }

        parts.push(document);
    }

    return parts;
}

function printDocument(path: AstPath<AnyKv3Node>, print: PrintChild): Doc
{
    const node = path.node as DocumentNode;
    const parts: Doc[] = [];

    if (node.header !== null)
    {
        parts.push(node.header.raw);
        parts.push(hardline);
    }

    if (node.leading.length > 0)
    {
        const leading = path.map(print, "leading");

        parts.push(printSequence(node.leading, leading));
        parts.push(hardline);
    }

    parts.push(path.call(print, "value"));

    if (node.trailing.length > 0)
    {
        parts.push(hardline);
        const trailing = path.map(print, "trailing");

        parts.push(printSequence(node.trailing, trailing));
    }

    parts.push(hardline);

    return parts;
}

function printObject(path: AstPath<AnyKv3Node>, print: PrintChild): Doc
{
    const node = path.node as ObjectNode;

    if (node.members.length === 0)
    {
        return "{}";
    }

    const memberDocuments = path.map(print, "members");
    const members = printSequence(node.members, memberDocuments);

    return [
        "{",
        indent([hardline, members]),
        hardline,
        "}",
    ];
}

function printEntry(path: AstPath<AnyKv3Node>, print: PrintChild): Doc
{
    const node = path.node as EntryNode;
    const value = path.call(print, "value");
    const isContainer = node.value.type === "Object" || node.value.type === "Array";
    const separator = node.value.type === "Object" ? hardline : line;
    const valueDocument = isContainer
        ? [separator, value]
        : indent([separator, value]);
    const entry = group([
        node.key,
        " =",
        valueDocument,
    ]);

    return [entry, printTrailingComments(path, print)];
}

function printArray(path: AstPath<AnyKv3Node>, print: PrintChild): Doc
{
    const node = path.node as ArrayNode;

    if (node.items.length === 0)
    {
        return "[]";
    }

    const hasComments = node.items.some((item) => item.type === "Comment");
    const hasNestedContainers = node.items.some((item) => {
        return item.type === "ArrayItem"
            && (item.value.type === "Array" || item.value.type === "Object");
    });

    const items = path.map(print, "items");
    const separator = [",", line];
    const contents = join(separator, items);
    const trailingComma = ifBreak(",");

    if (hasComments)
    {
        const commentedItems = path.map((itemPath) => {
            const item = itemPath.node as CommentNode | ArrayItemNode;

            if (item.type === "Comment")
            {
                return print(itemPath);
            }

            const value = itemPath.call(print, "value");
            const comments = itemPath.map(print, "trailingComments");
            const suffix = comments.length > 0
                ? [" ", join(" ", comments)]
                : "";

            return [value, ",", suffix];
        }, "items");

        return [
            "[",
            indent([hardline, join(hardline, commentedItems)]),
            hardline,
            "]",
        ];
    }

    return group([
        "[",
        indent([softline, contents, trailingComma]),
        softline,
        "]",
    ], {
        shouldBreak: hasNestedContainers,
    });
}

function printArrayItem(path: AstPath<AnyKv3Node>, print: PrintChild): Doc
{
    const value = path.call(print, "value");

    return [value, printTrailingComments(path, print)];
}

function printComment(node: CommentNode): Doc
{
    const lines = node.raw.split(/\r\n|\n|\r/u);

    if (lines.length === 1)
    {
        return node.raw;
    }

    const finalLine = lines.at(-1) ?? "";
    const closingIndent = finalLine.match(/^[\t ]*/u)?.[0] ?? "";
    const normalizedLines = lines.map((commentLine: string, index: number) => {
        if (index === 0 || closingIndent.length === 0)
        {
            return commentLine;
        }

        if (commentLine.startsWith(closingIndent))
        {
            return commentLine.slice(closingIndent.length);
        }

        return commentLine;
    });

    return join(hardline, normalizedLines);
}

export const print: Printer<AnyKv3Node>["print"] = (
    path,
    options,
    printChild,
): Doc =>
{
    const node = path.node;

    void options;

    switch (node.type)
    {
        case "Document":
            return printDocument(path, printChild);

        case "Header":
        case "String":
        case "Literal":
            return node.raw;

        case "Comment":
            return printComment(node);

        case "Object":
            return printObject(path, printChild);

        case "Entry":
            return printEntry(path, printChild);

        case "Array":
            return printArray(path, printChild);

        case "ArrayItem":
            return printArrayItem(path, printChild);

        case "TypedValue":
        {
            const typedValue = node as TypedValueNode;

            return [
                typedValue.annotation,
                ":",
                path.call(printChild, "value"),
            ];
        }

        default:
            throw new Error("Unknown KV3 AST node");
    }
};
