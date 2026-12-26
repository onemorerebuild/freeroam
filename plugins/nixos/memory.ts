// Remembers what in Roam belongs to what in the file.
import {
  bool,
  type JsonValue,
  map,
  nul,
  obj,
  opt,
  type Schema,
  type Static,
  str,
  ThingId,
  union,
  unknown,
  WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { nixosPlugin } from "./plugin.ts";
import type { ServerCtx } from "./roam.ts";

const RememberedItem = obj({
  project: WorkspaceId,
  thing: ThingId,
  once: bool(),
  /** What it was before the file changed it. Only for what was there already. */
  before: opt(unknown() as Schema<JsonValue>),
});

/** After a crash this project can be there without being in `projects`. */
const Making = obj({ path: str(), name: str(), parent: WorkspaceId, after: str() });

/** By path in the file. projects.ts writes the first two, items.ts the last. */
const Remembered = obj({
  projects: map(WorkspaceId),
  making: union([nul(), Making]),
  items: map(RememberedItem),
});

export type RememberedItem = Static<typeof RememberedItem>;
export type Making = Static<typeof Making>;
export type Remembered = Static<typeof Remembered>;

export type Memory = {
  readonly value: Remembered;
  change(edit: (draft: Remembered) => void, ctx: ServerCtx): Promise<unknown>;
};

export const MemoryDocument = nixosPlugin.document("memory", {
  version: 1,
  persist: true,
  checkpointWhen: (_value, _ops, { deltasSinceBase }) => deltasSinceBase >= 64,
  schema: Remembered,
  initial: () => ({ projects: {}, making: null, items: {} }),
});
