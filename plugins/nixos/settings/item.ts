import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type {
  Contract,
  JsonValue,
  KindName,
  Reference,
  ThingId,
  ThingKind,
  WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { makeThing, thingIdFor } from "@earendil-works/pi-roam/v1/server";
import type { Access } from "../access.ts";
import { part } from "../path.ts";
import { MADE_BY, type Roam, type ServerCtx, type Target } from "../roam.ts";

export type Item = {
  readonly path: string;
  readonly handler: Handler;
  readonly value: JsonValue | Resolve;
  readonly name?: string;
  /** Made once, after that it belongs to the people in the project. */
  readonly once: boolean;
};

/** Depends on what is on in the project. A value with a `problem` is still used. */
export type Resolve = (
  project: WorkspaceId,
  access: Access,
) => Promise<{ readonly value: JsonValue; readonly problem?: string }>;

export type Handler = {
  /** Where it is in a project: "session/model". */
  readonly place: string;
  readonly kind: KindName;
  /** A project has one at most, and it can be there already. */
  readonly single: boolean;
  id(pi: WorkspaceId, path: string): ThingId;
  make(roam: Roam, project: WorkspaceId, item: Item, value: JsonValue): Promise<ThingId>;
  read(roam: Roam, target: Target): Promise<JsonValue>;
  change(roam: Roam, target: Target, value: JsonValue): Promise<void>;
};

type Definition<C extends Contract, I, V> = {
  /** Not for a kind that is always `once`. */
  read?(ref: Reference<C>, ctx: ServerCtx): Promise<V>;
  write?(ref: Reference<C>, value: V, ctx: ServerCtx): Promise<unknown>;
  /** Not for a kind that always comes with Roam or a project. */
  input?(value: V): I;
  same?(now: V, value: V): boolean;
};

export function handlerOf<C extends Contract, I, F, V extends JsonValue>(
  place: string,
  Kind: ThingKind<C, I, F>,
  { read, write, input, same = isDeepStrictEqual }: Definition<C, I, V>,
): Handler {
  const { override, seed } = Kind.info;
  // A path can be longer than a key.
  const keyOf = (path: string) => createHash("sha256").update(path).digest("hex");
  return {
    place,
    kind: Kind.name,
    single: override || seed !== undefined,
    id: (pi, path) => thingIdFor(pi, Kind, keyOf(path)),
    make: async ({ things, ctx }, workspace, { path, name = seed!.name }, value) => {
      const thing = { workspace, name, input: input!(value as V), key: keyOf(path), by: MADE_BY };
      return (await makeThing(things, Kind, thing, ctx)).thing;
    },
    read: async (roam, target) => read!(await roam.open(Kind, target), roam.ctx),
    change: async (roam, target, value) => {
      const ref = await roam.open(Kind, target);
      if (!same(await read!(ref, roam.ctx), value as V)) await write!(ref, value as V, roam.ctx);
    },
  };
}

export const itemOf = (
  project: string,
  handler: Handler,
  value: JsonValue | Resolve,
  { name, once = false }: { readonly name?: string; readonly once?: boolean } = {},
): Item => ({
  path: `${project}/${handler.place}${name === undefined ? "" : part(name)}`,
  handler,
  value,
  once,
  ...(name === undefined ? {} : { name }),
});
