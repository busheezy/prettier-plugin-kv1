export interface Kv1Node {
  type: string;
  start: number;
  end: number;
}

export interface CommentNode extends Kv1Node {
  type: "Comment";
  raw: string;
  hasBlankLineBefore?: boolean;
}

export interface ScalarNode extends Kv1Node {
  type: "Scalar";
  raw: string;
}

export interface ObjectNode extends Kv1Node {
  type: "Object";
  members: SequenceNode[];
}

export interface EntryNode extends Kv1Node {
  type: "Entry";
  key: ScalarNode;
  value: ValueNode;
  condition: string | null;
  trailingComments: CommentNode[];
  hasBlankLineBefore?: boolean;
}

export interface DocumentNode extends Kv1Node {
  type: "Document";
  members: SequenceNode[];
}

export type ValueNode = ScalarNode | ObjectNode;

export type SequenceNode = CommentNode | EntryNode;

export type AnyKv1Node = DocumentNode | CommentNode | ScalarNode | ObjectNode | EntryNode;
