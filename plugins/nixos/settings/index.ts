// A new setting gets its own file here, and a line in both lists.
import type { Project } from "../file.ts";
import { projectOf } from "../path.ts";
import { DOMAINS } from "./domains.ts";
import { FILE_HANDLERS, fileItems } from "./files.ts";
import type { Handler, Item } from "./item.ts";
import { MACHINE } from "./machines.ts";
import { type Session, SESSION_HANDLERS, sessionItems } from "./session.ts";
import { TEXT_HANDLERS, textItems } from "./texts.ts";
import { TOOL_HANDLERS, toolItems, type ToolWords } from "./tools.ts";

/** From above, with what the project says itself on top. */
export type Inherited = {
  readonly folder: string;
  readonly machine: string;
  readonly tools: ToolWords;
  readonly session: Session;
};

export const HANDLERS: readonly Handler[] = [
  ...TOOL_HANDLERS,
  ...FILE_HANDLERS,
  ...SESSION_HANDLERS,
  ...TEXT_HANDLERS,
  MACHINE,
  DOMAINS,
];

export const itemsOf = (project: string, words: Project, inherited: Inherited): Item[] => [
  ...toolItems(project, words.tools, inherited.tools),
  ...fileItems(project, words.files),
  ...sessionItems(project, words.session, inherited),
  ...textItems(project, words),
];

/** Only for `single` ones: the others have a name in their path. */
export const handlerAt = (path: string): Handler =>
  HANDLERS.find(({ place }) => place === path.slice(projectOf(path).length + 1))!;
