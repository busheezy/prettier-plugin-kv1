import { doc } from "prettier";
import type { AstPath, Doc, Printer } from "prettier";

import type {
  AnyKv1Node,
  CommentNode,
  DocumentNode,
  EntryNode,
  ObjectNode,
  SequenceNode,
} from "./ast.js";

type PrintChild = Parameters<Printer<AnyKv1Node>["print"]>[2];

const { breakParent, hardline, indent, join } = doc.builders;

function printTrailingComments(path: AstPath<AnyKv1Node>, print: PrintChild): Doc {
  const node = path.node as EntryNode;

  if (node.trailingComments.length === 0) {
    return "";
  }

  const comments = path.map(print, "trailingComments");

  return [" ", join(" ", comments), breakParent];
}

function printSequence(nodes: SequenceNode[], documents: Doc[]): Doc {
  const parts: Doc[] = [];

  for (let index = 0; index < documents.length; index += 1) {
    const node = nodes[index];
    const document = documents[index];

    if (node === undefined || document === undefined) {
      continue;
    }

    if (index > 0) {
      parts.push(hardline);

      if (node.hasBlankLineBefore) {
        parts.push(hardline);
      }
    }

    parts.push(document);
  }

  return parts;
}

function printDocument(path: AstPath<AnyKv1Node>, print: PrintChild): Doc {
  const node = path.node as DocumentNode;

  if (node.members.length === 0) {
    return "";
  }

  const memberDocuments = path.map(print, "members");
  const members = printSequence(node.members, memberDocuments);

  return [members, hardline];
}

function printObject(path: AstPath<AnyKv1Node>, print: PrintChild): Doc {
  const node = path.node as ObjectNode;

  if (node.members.length === 0) {
    return ["{", hardline, "}"];
  }

  const memberDocuments = path.map(print, "members");
  const members = printSequence(node.members, memberDocuments);

  return ["{", indent([hardline, members]), hardline, "}"];
}

function printEntry(path: AstPath<AnyKv1Node>, print: PrintChild): Doc {
  const node = path.node as EntryNode;
  const key = path.call(print, "key");
  const value = path.call(print, "value");
  const separator = node.value.type === "Object" ? hardline : "\t";
  const condition = node.condition === null ? "" : ["\t", node.condition];

  return [key, separator, value, condition, printTrailingComments(path, print)];
}

function printComment(node: CommentNode): Doc {
  const lines = node.raw.split(/\r\n|\n|\r/u);

  if (lines.length === 1) {
    return node.raw;
  }

  const finalLine = lines.at(-1) ?? "";
  const closingIndent = finalLine.match(/^[\t ]*/u)?.[0] ?? "";
  const normalizedLines = lines.map((commentLine: string, index: number) => {
    if (index === 0 || closingIndent.length === 0) {
      return commentLine;
    }

    if (commentLine.startsWith(closingIndent)) {
      return commentLine.slice(closingIndent.length);
    }

    return commentLine;
  });

  return join(hardline, normalizedLines);
}

export const print: Printer<AnyKv1Node>["print"] = (path, options, printChild): Doc => {
  const node = path.node;

  void options;

  switch (node.type) {
    case "Document":
      return printDocument(path, printChild);

    case "Scalar":
      return node.raw;

    case "Comment":
      return printComment(node);

    case "Object":
      return printObject(path, printChild);

    case "Entry":
      return printEntry(path, printChild);

    default:
      throw new Error("Unknown KV1 AST node");
  }
};
