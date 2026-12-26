// Machines over SSH, described at the top. Projects switch them on by name.
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  int,
  map,
  obj,
  opt,
  type Static,
  str,
  type ThingId,
  type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
  SshHost,
  type SshHostInput,
  SshHostKeys,
  SshHostName,
} from "@earendil-works/pi-roam/v1/ssh";
import { valueOf } from "../roam.ts";
import { handlerOf, type Item, itemOf } from "./item.ts";

export const Machines = map(
  obj({
    host: SshHostName,
    user: opt(str({ min: 1, max: 255 })),
    port: opt(int({ min: 1, max: 65535 })),
    key: opt(str({ min: 1, max: 4096 })),
    hostKeys: opt(SshHostKeys),
  }),
);

/** Roam only shows the fingerprint of a host key. */
function fingerprintOf(hostKey: string): string {
  const digest = createHash("sha256").update(Buffer.from(hostKey.split(" ")[1]!, "base64"));
  return `SHA256:${digest.digest("base64").replace(/=+$/, "")}`;
}

export const MACHINE = handlerOf("machines", SshHost, {
  read: async (ref, ctx) =>
    ({
      address: await valueOf(ref.address!, ctx),
      signIn: await valueOf(ref.signIn!, ctx),
      hostKeys: (await valueOf(ref.hostKey!, ctx)).rows.map(({ fingerprint }) => fingerprint),
    }) as SshHostInput,
  // This breaks the connection, so `same` has to be right.
  write: (ref, machine: SshHostInput, ctx) => ref.setAddress!(machine, ctx),
  input: (machine) => machine,
  same: (now, { address, signIn, hostKeys }) =>
    isDeepStrictEqual([now.address, now.signIn], [address, signIn]) &&
    // Without host keys in the file, the ones in Roam stay.
    (hostKeys.length === 0 ||
      isDeepStrictEqual(now.hostKeys.toSorted(), hostKeys.map(fingerprintOf).toSorted())),
});

export const machineItems = (machines: Static<typeof Machines> = {}): Item[] =>
  Object.entries(machines).map(([name, { host, user, port, key, hostKeys = [] }]) => {
    const address = {
      host,
      ...(port === undefined ? {} : { port }),
      ...(user === undefined ? {} : { user }),
    };
    const signIn = { kind: "system", ...(key === undefined ? {} : { identityFile: key }) };
    return itemOf("", MACHINE, { address, signIn, hostKeys: [...hostKeys] }, { name });
  });

export const machineId = (pi: WorkspaceId, name: string): ThingId =>
  MACHINE.id(pi, itemOf("", MACHINE, null, { name }).path);
