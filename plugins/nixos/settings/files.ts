import {
  bool,
  type Contract,
  obj,
  opt,
  type Static,
  type ThingKind,
  type until,
} from "@earendil-works/pi-roam/v1";
import { AgentsFilesKind, SkillsKind, TemplatesKind } from "@earendil-works/pi-roam/v1/prompt";
import { type ServerCtx, valueOf } from "../roam.ts";
import { type Handler, handlerOf, type Item, itemOf } from "./item.ts";

export const Files = obj({ agents: opt(bool()), skills: opt(bool()), prompts: opt(bool()) });

/** Roam has a switch for each place it looks in, the file has one word for all of them. */
const SWITCHES = {
  agents: ["serverGlobal", "machineGlobal", "workingFolder"],
  skills: ["user", "project"],
  prompts: ["user", "project"],
} as const;

type Word = keyof typeof SWITCHES;
type Switches = Record<string, boolean>;

function files<C extends Contract, I, F>(word: Word, Kind: ThingKind<C, I, F>): Handler {
  type Ref = Record<string, Parameters<typeof until<boolean>>[0]> & {
    set(switches: Switches, ctx: ServerCtx): Promise<unknown>;
  };
  return handlerOf(`files/${word}`, Kind, {
    read: async (ref, ctx) => {
      const now: Switches = {};
      for (const name of SWITCHES[word])
        now[name] = await valueOf((ref as unknown as Ref)[name]!, ctx);
      return now;
    },
    write: (ref, switches: Switches, ctx) => (ref as unknown as Ref).set(switches, ctx),
    input: (switches) => switches as I,
  });
}

const FILES: Readonly<Record<Word, Handler>> = {
  agents: files("agents", AgentsFilesKind),
  skills: files("skills", SkillsKind),
  prompts: files("prompts", TemplatesKind),
};

export const FILE_HANDLERS: readonly Handler[] = Object.values(FILES);

export const fileItems = (project: string, words: Static<typeof Files> = {}): Item[] =>
  (Object.keys(FILES) as Word[]).flatMap((word) => {
    const on = words[word];
    if (on === undefined) return [];
    const switches = Object.fromEntries(SWITCHES[word].map((name) => [name, on]));
    return [itemOf(project, FILES[word], switches)];
  });
