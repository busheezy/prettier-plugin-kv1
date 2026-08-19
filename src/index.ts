import { parse } from "./parser.js";
import { print } from "./printer.js";
import type { Plugin } from "prettier";

import type { AnyKv3Node } from "./ast.js";

export const languages: NonNullable<Plugin<AnyKv3Node>["languages"]> = [
    {
        name: "Valve KeyValues3",
        aliases: ["kv3", "keyvalues3"],
        extensions: [".kv3", ".vsndevts"],
        parsers: ["kv3"],
        vscodeLanguageIds: ["kv3"],
    },
];

export const parsers: NonNullable<Plugin<AnyKv3Node>["parsers"]> = {
    kv3: {
        parse,
        astFormat: "kv3-ast",
        locStart(node)
        {
            return node.start;
        },
        locEnd(node)
        {
            return node.end;
        },
    },
};

export const printers: NonNullable<Plugin<AnyKv3Node>["printers"]> = {
    "kv3-ast": {
        print,
        getVisitorKeys(node)
        {
            switch (node.type)
            {
                case "Document":
                    return ["header", "leading", "value", "trailing"];

                case "Object":
                    return ["members"];

                case "Entry":
                case "ArrayItem":
                    return ["value", "trailingComments"];

                case "Array":
                    return ["items"];

                case "TypedValue":
                    return ["value"];

                default:
                    return [];
            }
        },
    },
};

export const defaultOptions: NonNullable<
    Plugin<AnyKv3Node>["defaultOptions"]
> = {
    tabWidth: 4,
    useTabs: true,
};

const plugin: Plugin<AnyKv3Node> = {
    languages,
    parsers,
    printers,
    defaultOptions,
};

export default plugin;
