// The first address is the one in links.
import { arr, str } from "@earendil-works/pi-roam/v1";
import { PublicAddressKind } from "@earendil-works/pi-roam/v1/public-address";
import { valueOf } from "../roam.ts";
import { handlerOf, type Item, itemOf } from "./item.ts";

export const Domains = arr(str({ min: 1, max: 200 }));

export const DOMAINS = handlerOf("domains", PublicAddressKind, {
  read: (ref, ctx) => valueOf(ref.hosts!, ctx),
  // All of them off and on again, for the order. Roam does this in one change.
  write: async (ref, hosts: string[], ctx) =>
    ref.change!({ remove: [...(await valueOf(ref.hosts!, ctx))], add: hosts }, ctx),
});

export const domainItems = (domains?: readonly string[]): Item[] =>
  domains === undefined ? [] : [itemOf("", DOMAINS, [...domains])];
