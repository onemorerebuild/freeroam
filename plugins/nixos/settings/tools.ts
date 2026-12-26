import {
  bool,
  type Contract,
  type JsonValue,
  obj,
  opt,
  type ThingKind,
  type until,
} from "@earendil-works/pi-roam/v1";
import { MessagesKind } from "@earendil-works/pi-roam/v1/agent-to-agent";
import { ContextToolsKind } from "@earendil-works/pi-roam/v1/context";
import { PluginToolsKind } from "@earendil-works/pi-roam/v1/control";
import { DocsToolsKind } from "@earendil-works/pi-roam/v1/docs";
import { CodemodeKind, PlacesToolsKind } from "@earendil-works/pi-roam/v1/harness";
import { ModelToolsKind } from "@earendil-works/pi-roam/v1/model-tools";
import { PortsKind } from "@earendil-works/pi-roam/v1/ports";
import { SubagentToolsKind } from "@earendil-works/pi-roam/v1/subagents";
import { TerminalToolsKind } from "@earendil-works/pi-roam/v1/terminals";
import { CodingToolsKind } from "@earendil-works/pi-roam/v1/tools";
import { ReviewToolsKind } from "@earendil-works/pi-roam/v1/vcs";
import { type ServerCtx, valueOf } from "../roam.ts";
import { type Handler, handlerOf, type Item, itemOf } from "./item.ts";

export type ToolWords = Readonly<Record<string, boolean | undefined>>;

type ToolSetting = {
  readonly handler: Handler;
  readonly words: readonly string[];
  value(tools: ToolWords): JsonValue;
};

/** From the kind itself, so a new one is never missed. */
function switchesOf(Kind: { readonly info: ThingKind["info"] }): string[] {
  const input = Kind.info.input as unknown as {
    properties: { disabled: { items: { anyOf: { const: string }[] } } };
  };
  return input.properties.disabled.items.anyOf.map((option) => option.const);
}

/** These kinds all have this, but share no type for it. */
type Switches = {
  readonly disabled: Parameters<typeof until<readonly string[]>>[0];
  switchTool(change: { tool: string; on: boolean }, ctx: ServerCtx): Promise<unknown>;
};

function switches<C extends Contract, I, F>(Kind: ThingKind<C, I, F>): Handler {
  const all = switchesOf(Kind);
  const offNow = async (ref: unknown, ctx: ServerCtx) => {
    const off = await valueOf((ref as Switches).disabled, ctx);
    return all.filter((tool) => off.includes(tool));
  };
  return handlerOf(`tools/${Kind.name}`, Kind, {
    read: offNow,
    write: async (ref, off: string[], ctx) => {
      const before = await offNow(ref, ctx);
      for (const tool of all)
        if (before.includes(tool) !== off.includes(tool))
          await (ref as unknown as Switches).switchTool({ tool, on: !off.includes(tool) }, ctx);
    },
    input: (disabled) => ({ disabled }) as I,
  });
}

/** `manage` is not a tool: it says who may change them. */
function wordPerTool<C extends Contract, I, F>(Kind: ThingKind<C, I, F>): ToolSetting {
  const words = switchesOf(Kind).filter((tool) => tool !== "manage");
  return {
    handler: switches(Kind),
    words,
    value: (tools) => words.filter((tool) => tools[tool] === false),
  };
}

const oneWord = <C extends Contract, I, F>(
  word: string,
  Kind: ThingKind<C, I, F>,
): ToolSetting => ({
  handler: switches(Kind),
  words: [word],
  value: (tools) => (tools[word] === false ? switchesOf(Kind) : []),
});

const oneSwitch = (word: string, handler: Handler): ToolSetting => ({
  handler,
  words: [word],
  value: (tools) => tools[word] !== false,
});

const SUBAGENTS = handlerOf(`tools/${SubagentToolsKind.name}`, SubagentToolsKind, {
  read: (ref, ctx) => valueOf(ref.enabled!, ctx),
  write: (ref, enabled: boolean, ctx) => ref.set!({ enabled }, ctx),
  input: (enabled) => ({ enabled }),
});

const CODEMODE = handlerOf(`tools/${CodemodeKind.name}`, CodemodeKind, {
  read: (ref, ctx) => valueOf(ref.enabled!, ctx),
  write: (ref, on: boolean, ctx) => ref.switchCodemode!({ on }, ctx),
  input: (enabled) => ({ enabled }),
});

const TOOLS: readonly ToolSetting[] = [
  wordPerTool(CodingToolsKind),
  wordPerTool(ModelToolsKind),
  oneWord("terminals", TerminalToolsKind),
  oneWord("reviews", ReviewToolsKind),
  oneWord("ports", PortsKind),
  oneWord("docs", DocsToolsKind),
  oneWord("context", ContextToolsKind),
  oneWord("messages", MessagesKind),
  oneWord("places", PlacesToolsKind),
  oneWord("plugins", PluginToolsKind),
  oneSwitch("subagents", SUBAGENTS),
  oneSwitch("codemode", CODEMODE),
];

export const TOOL_WORDS: readonly string[] = TOOLS.flatMap(({ words }) => words);
export const TOOL_HANDLERS: readonly Handler[] = TOOLS.map(({ handler }) => handler);

export const Tools = obj(Object.fromEntries(TOOL_WORDS.map((word) => [word, opt(bool())])));

export const toolItems = (project: string, own: ToolWords = {}, tools: ToolWords): Item[] =>
  TOOLS.filter(({ words }) => words.some((word) => own[word] !== undefined)).map(
    ({ handler, value }) => itemOf(project, handler, value(tools)),
  );
