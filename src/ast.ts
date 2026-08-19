export interface Kv3Node
{
    type: string;
    start: number;
    end: number;
}

export interface HeaderNode extends Kv3Node
{
    type: "Header";
    raw: string;
}

export interface CommentNode extends Kv3Node
{
    type: "Comment";
    raw: string;
    hasBlankLineBefore?: boolean;
}

export interface StringNode extends Kv3Node
{
    type: "String";
    raw: string;
    multiline: boolean;
}

export interface LiteralNode extends Kv3Node
{
    type: "Literal";
    raw: string;
    multiline: boolean;
}

export interface TypedValueNode extends Kv3Node
{
    type: "TypedValue";
    annotation: string;
    value: ValueNode;
}

export interface ObjectNode extends Kv3Node
{
    type: "Object";
    members: ObjectMemberNode[];
}

export interface EntryNode extends Kv3Node
{
    type: "Entry";
    key: string;
    value: ValueNode;
    trailingComments: CommentNode[];
    hasBlankLineBefore?: boolean;
}

export interface ArrayNode extends Kv3Node
{
    type: "Array";
    items: ArrayMemberNode[];
    trailingComma: boolean;
}

export interface ArrayItemNode extends Kv3Node
{
    type: "ArrayItem";
    value: ValueNode;
    trailingComments: CommentNode[];
    hasBlankLineBefore?: boolean;
}

export interface DocumentNode extends Kv3Node
{
    type: "Document";
    header: HeaderNode | null;
    leading: CommentNode[];
    value: ValueNode;
    trailing: CommentNode[];
}

export type ValueNode =
    | StringNode
    | LiteralNode
    | TypedValueNode
    | ObjectNode
    | ArrayNode;

export type ObjectMemberNode = CommentNode | EntryNode;

export type ArrayMemberNode = CommentNode | ArrayItemNode;

export type SequenceNode = ObjectMemberNode | ArrayMemberNode;

export type TrailingCommentNode = EntryNode | ArrayItemNode;

export type AnyKv3Node =
    | DocumentNode
    | HeaderNode
    | CommentNode
    | ValueNode
    | EntryNode
    | ArrayItemNode;
