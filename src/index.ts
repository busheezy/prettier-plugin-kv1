import { parse } from "./parser.js";
import { print } from "./printer.js";
import type { Plugin } from "prettier";

import type { AnyKv1Node } from "./ast.js";

export const languages: NonNullable<Plugin<AnyKv1Node>["languages"]> = [
  {
    name: "Valve KeyValues1",
    aliases: ["kv1", "keyvalues", "keyvalues1"],
    extensions: [".gi", ".kv", ".res", ".vdf", ".vmf", ".vmt"],
    parsers: ["kv1"],
    vscodeLanguageIds: ["vdf"],
  },
];

export const parsers: NonNullable<Plugin<AnyKv1Node>["parsers"]> = {
  kv1: {
    parse,
    astFormat: "kv1-ast",
    locStart(node) {
      return node.start;
    },
    locEnd(node) {
      return node.end;
    },
  },
};

export const printers: NonNullable<Plugin<AnyKv1Node>["printers"]> = {
  "kv1-ast": {
    print,
    getVisitorKeys(node) {
      switch (node.type) {
        case "Document":
        case "Object":
          return ["members"];

        case "Entry":
          return ["key", "value", "trailingComments"];

        default:
          return [];
      }
    },
  },
};

export const defaultOptions: NonNullable<Plugin<AnyKv1Node>["defaultOptions"]> = {
  tabWidth: 4,
  useTabs: true,
};

const plugin: Plugin<AnyKv1Node> = {
  languages,
  parsers,
  printers,
  defaultOptions,
};

export default plugin;
