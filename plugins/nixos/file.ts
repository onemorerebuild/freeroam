import {
  arr,
  bool,
  type JsonValue,
  map,
  obj,
  opt,
  type Schema,
  type Static,
  str,
  unknown,
} from "@earendil-works/pi-roam/v1";
import { defineConfigFile } from "@earendil-works/pi-roam/v1/server";
import { nixosPlugin } from "./plugin.ts";
import { Domains } from "./settings/domains.ts";
import { Files } from "./settings/files.ts";
import { Machines } from "./settings/machines.ts";
import { Session } from "./settings/session.ts";
import { TEXTS } from "./settings/texts.ts";
import { Tools } from "./settings/tools.ts";

const Names = arr(str({ min: 1, max: 200 }));

const EVERYWHERE = {
  folder: opt(str({ min: 1 })),
  tools: opt(Tools),
  files: opt(Files),
  session: opt(Session),
  ...TEXTS,
  /** Checked one by one in plan.ts, so a mistake in one does not stop the others. */
  projects: opt(map(unknown() as Schema<JsonValue>)),
};

export const Project = obj({
  ...EVERYWHERE,
  private: opt(bool()),
  ai: opt(Names),
  mcp: opt(Names),
  machines: opt(Names),
});

export const File = obj({ ...EVERYWHERE, domains: opt(Domains), machines: opt(Machines) });

export type Project = Static<typeof Project>;
export type File = Static<typeof File>;

export const FOLLOWER = nixosPlugin.id("follower");

export const NixosFile = defineConfigFile({
  name: "nixos.json",
  format: "json",
  schema: File,
  display: { "/projects/*": "present" },
  reporters: [FOLLOWER],
});
