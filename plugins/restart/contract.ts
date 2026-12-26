import {
  int,
  lit,
  method,
  nul,
  obj,
  Server,
  type Static,
  str,
  union,
} from "@earendil-works/pi-roam/v1";
import { restartPlugin } from "./plugin.ts";

export const Why = str({ min: 1, max: 200 });

export const Status = union([
  obj({ kind: lit("running") }),
  /** `working` is how many sessions it waits for. */
  obj({ kind: lit("waiting"), why: union([nul(), Why]), working: int({ min: 0 }) }),
  obj({ kind: lit("refused"), why: str() }),
]);
export type Status = Static<typeof Status>;

/** For the page of an owner. */
export const RestartBar = restartPlugin.remote("bar", {
  version: 1,
  params: {},
  hostAddress: () => Server(),
  admission: obj({}),
  state: { status: Status },
  methods: { now: method() },
});
