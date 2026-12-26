// From the file to a flat list: Roam itself first, and every project after the one it is in.
import { join, resolve } from "node:path";
import { checkValue, type JsonValue } from "@earendil-works/pi-roam/v1";
import type { List } from "./access.ts";
import { type File, Project } from "./file.ts";
import { nameOf, part } from "./path.ts";
import { THIS_DEVICE } from "./roam.ts";
import { domainItems } from "./settings/domains.ts";
import { type Inherited, itemsOf } from "./settings/index.ts";
import type { Item } from "./settings/item.ts";
import { machineItems } from "./settings/machines.ts";

/** Roam itself, or a project. */
export type Level = Pick<Inherited, "folder" | "machine"> & {
  readonly path: string;
  readonly name: string;
  readonly private: boolean;
  readonly lists: { readonly [L in List]?: readonly string[] | undefined };
  readonly items: readonly Item[];
};

export type Problem = { readonly path: string; readonly text: string };

export type Plan = {
  readonly levels: Level[];
  readonly problems: Problem[];
  /** What these have in Roam stays as it is. */
  readonly unreadable: string[];
};

export function planOf({ machines, domains, ...words }: File, home: string): Plan {
  const plan: Plan = { levels: [], problems: [], unreadable: [] };
  const roam = { folder: home, machine: THIS_DEVICE, tools: {}, session: {} };
  addLevel(plan, "", words, roam, [...machineItems(machines), ...domainItems(domains)]);
  return plan;
}

function addLevel(
  plan: Plan,
  path: string,
  words: Project,
  above: Inherited,
  items: readonly Item[] = [],
): void {
  const name = nameOf(path);
  const inherited: Inherited = {
    folder:
      words.folder === undefined ? join(above.folder, name) : resolve(above.folder, words.folder),
    machine: words.machines?.[0] ?? above.machine,
    tools: { ...above.tools, ...words.tools },
    session: { ...above.session, ...words.session },
  };
  plan.levels.push({
    path,
    name,
    folder: inherited.folder,
    machine: inherited.machine,
    private: words.private ?? false,
    lists: { ai: words.ai, mcp: words.mcp, machines: words.machines },
    items: [...items, ...itemsOf(path, words, inherited)],
  });
  for (const [child, raw] of Object.entries(words.projects ?? {}))
    addProject(plan, `${path}/projects${part(child)}`, raw, inherited);
}

function addProject(plan: Plan, path: string, words: JsonValue, above: Inherited): void {
  const mistake = checkValue(Project, words);
  if (mistake === undefined) addLevel(plan, path, words as Project, above);
  else {
    plan.unreadable.push(path);
    plan.problems.push({ path, text: mistake });
  }
}
