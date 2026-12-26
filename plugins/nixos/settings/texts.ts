import { arr, bool, map, obj, opt, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { valueOf } from "../roam.ts";
import { type Handler, handlerOf, type Item, itemOf } from "./item.ts";

export const TEXTS = {
  instructions: opt(map(str())),
  documents: opt(map(union([str(), obj({ text: str(), once: bool() })]))),
  widgets: opt(map(str())),
  boards: opt(arr(str({ min: 1, max: 200 }))),
};
const Texts = obj(TEXTS);

const INSTRUCTIONS = handlerOf("instructions", InstructionsKind, {
  read: (ref, ctx) => valueOf(ref.text!, ctx),
  write: (ref, text: string, ctx) => ref.set!({ text }, ctx),
  input: (text) => ({ text }),
});

const DOCUMENT = handlerOf("documents", DocumentKind, {
  read: async (ref, ctx) => (await ref.readText!({}, ctx)).markdown,
  write: (ref, markdown: string, ctx) => ref.writeText!({ markdown }, ctx),
  input: (markdown) => ({ markdown }),
});

const WIDGET = handlerOf("widgets", WidgetKind, {
  read: async (ref, ctx) => (await ref.readVersion!({}, ctx)).html,
  write: (ref, html: string, ctx) => ref.writeVersion!({ html }, ctx),
  input: (html) => ({ html }),
});

/** What is drawn on it belongs to the people in the project. */
const BOARD = handlerOf("boards", BoardKind, { input: () => ({}) });

export const TEXT_HANDLERS: readonly Handler[] = [INSTRUCTIONS, DOCUMENT, WIDGET, BOARD];

export function textItems(
  project: string,
  { instructions = {}, documents = {}, widgets = {}, boards = [] }: Static<typeof Texts>,
): Item[] {
  return [
    ...Object.entries(instructions).map(([name, text]) =>
      itemOf(project, INSTRUCTIONS, text, { name }),
    ),
    ...Object.entries(documents).map(([name, document]) =>
      typeof document === "string"
        ? itemOf(project, DOCUMENT, document, { name })
        : itemOf(project, DOCUMENT, document.text, { name, once: document.once }),
    ),
    ...Object.entries(widgets).map(([name, html]) => itemOf(project, WIDGET, html, { name })),
    ...boards.map((name) => itemOf(project, BOARD, null, { name, once: true })),
  ];
}
