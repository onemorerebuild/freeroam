// Which AI accounts, MCP servers and machines are on in a project.
import {
  type KindName,
  type ThingId,
  type WorkspaceId,
  withTicks,
} from "@earendil-works/pi-roam/v1";
import { Machine, type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { McpServerKind } from "@earendil-works/pi-roam/v1/mcp";
import {
  builtInModelProviders,
  CompatibleKind,
  ModelProvider,
} from "@earendil-works/pi-roam/v1/providers";
import { thingIdFor } from "@earendil-works/pi-roam/v1/server";
import { type Roam, THIS_DEVICE } from "./roam.ts";
import { machineId } from "./settings/machines.ts";

export const LISTS = ["ai", "mcp", "machines"] as const;
export type List = (typeof LISTS)[number];

export const KINDS: Readonly<Record<List, KindName>> = {
  ai: ModelProvider.name,
  mcp: McpServerKind.name,
  machines: Machine.name,
};

export class Access {
  readonly roam: Roam;

  constructor(roam: Roam) {
    this.roam = roam;
  }

  async limit(project: WorkspaceId, list: List, names?: readonly string[]): Promise<void> {
    const rows = await this.roam.rows(project, KINDS[list], "above");
    const on = new Set<ThingId>();
    const problems: string[] = [];
    for (const name of names ?? []) {
      const thing = await this.find(list, name);
      if (thing === undefined) problems.push(`there is no "${name}"`);
      else if (rows.every((row) => row.thing !== thing))
        problems.push(`${name} is off in the project above it`);
      else on.add(thing);
    }
    for (const { thing, hidden } of rows) {
      const shown = names === undefined || on.has(thing);
      if (hidden === shown) await this.#switch(project, thing, shown);
    }
    // Last, so a wrong name never leaves something on.
    if (problems.length > 0) throw new Error(problems.join(", "));
  }

  async find(list: List, name: string): Promise<ThingId | undefined> {
    const ids = await this.#idsOf(list, name);
    const rows = await this.roam.rows(this.roam.pi, KINDS[list], "here");
    return rows.find(({ thing }) => ids.includes(thing))?.thing;
  }

  async isOn(project: WorkspaceId, list: List, id: string): Promise<boolean> {
    const rows = await this.roam.rows(project, KINDS[list], "both");
    return rows.some(({ thing, hidden }) => thing === id && !hidden);
  }

  /** A machine has the id of its thing. */
  async machine(name: string): Promise<MachineId> {
    const thing = await this.find("machines", name);
    if (thing === undefined) throw new Error(`there is no "${name}"`);
    return thing as string as MachineId;
  }

  async #switch(project: WorkspaceId, thing: ThingId, shown: boolean): Promise<void> {
    const workspace = withTicks(await this.roam.workspace(project), "hide")!;
    await workspace.hideThing({ thing, shown }, this.roam.ctx);
  }

  async #idsOf(list: List, name: string): Promise<ThingId[]> {
    const { pi } = this.roam;
    if (list === "mcp") return [thingIdFor(pi, McpServerKind, name)];
    if (list === "machines")
      return [name === THIS_DEVICE ? await this.roam.one(ThisDevice.name) : machineId(pi, name)];
    const builtIn = builtInModelProviders().filter((Kind) => Kind.name === `pi.providers.${name}`);
    return [CompatibleKind, ...builtIn].map((Kind) => thingIdFor(pi, Kind, name));
  }
}
