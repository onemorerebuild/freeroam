import {
  type Contract,
  type Ctx,
  type KindName,
  type ParamsOf,
  type PiRoamPrincipal,
  type Reference,
  type ThingId,
  ThingsList,
  until,
  Workspace,
  type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { nixosPlugin } from "./plugin.ts";

/** The server may do everything, so a `!` behind something of Roam is always right. */
export type ServerCtx = Ctx<PiRoamPrincipal>;

export const MADE_BY = { kind: "plugin", plugin: nixosPlugin.name } as const;

export const THIS_DEVICE = "this-device";

export type Target = { readonly workspace: WorkspaceId; readonly thing: ThingId };

export const valueOf = <T>(member: Parameters<typeof until<T>>[0], ctx: ServerCtx): Promise<T> =>
  until(member, () => true, ctx);

export class Roam {
  readonly ctx: ServerCtx;
  readonly things: Reference<typeof Things>;
  readonly pi: WorkspaceId;

  private constructor(ctx: ServerCtx, things: Reference<typeof Things>, pi: WorkspaceId) {
    this.ctx = ctx;
    this.things = things;
    this.pi = pi;
  }

  static async for(ctx: ServerCtx): Promise<Roam> {
    const things = await ctx.get(Things, {});
    return new Roam(ctx, things, await things.pi({}, ctx));
  }

  open<C extends Contract>(Kind: { readonly contract: C }, target: Target): Promise<Reference<C>> {
    return this.ctx.get(Kind.contract, target as ParamsOf<C>);
  }

  workspace(workspace: WorkspaceId): Promise<Reference<typeof Workspace>> {
    return this.ctx.get(Workspace, { workspace });
  }

  /** Roam makes these itself, a moment after its first start. */
  async one(kind: KindName): Promise<ThingId> {
    const { thing } = await this.ctx.get(OneThing, { kind });
    return until(thing, (id) => id !== "", this.ctx);
  }

  async rows(workspace: WorkspaceId, kind: KindName, from: "here" | "above" | "both") {
    const at = { workspace, kind, from: from === "both" ? ("" as const) : from };
    const { list } = await this.ctx.get(ThingsList, at);
    return (await valueOf(list, this.ctx)).rows;
  }
}
