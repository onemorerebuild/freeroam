// Puts the settings of a project in Roam, and takes away what the file no longer says.
import type { JsonValue, ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { Access } from "./access.ts";
import type { Memory, RememberedItem } from "./memory.ts";
import { projectOf } from "./path.ts";
import type { Plan } from "./plan.ts";
import type { Roam, Target } from "./roam.ts";
import { handlerAt } from "./settings/index.ts";
import type { Handler, Item, Resolve } from "./settings/item.ts";

export class Items {
  readonly #roam: Roam;
  readonly #memory: Memory;
  readonly #access: Access;

  constructor(roam: Roam, memory: Memory, access: Access) {
    this.#roam = roam;
    this.#memory = memory;
    this.#access = access;
  }

  async put(item: Item, project: WorkspaceId): Promise<void> {
    const { path, handler, once } = item;
    const last = this.#lastTime(path, project);
    if (once && last?.once) return;
    const { value, problem } = await this.#valueOf(item, project);
    const existing = await this.#existing(handler, project);
    // It came with Roam, or somebody made it.
    const isTheirs = existing !== undefined && existing !== handler.id(this.#roam.pi, path);
    const thing = isTheirs ? existing : await handler.make(this.#roam, project, item, value);
    const target = { workspace: project, thing };
    const before = isTheirs ? await this.#before(handler, target, last) : undefined;
    await this.#memory.change((draft) => {
      draft.items[path] = { project, thing, once, ...(before === undefined ? {} : { before }) };
    }, this.#roam.ctx);
    if (!once) await handler.change(this.#roam, target, value);
    if (problem !== undefined) throw new Error(problem);
  }

  /** Not in a project that is gone: that goes to the archive with everything in it. */
  leftovers({ levels }: Plan): string[] {
    const projects = new Set(levels.map(({ path }) => path));
    const wanted = new Set(levels.flatMap(({ items }) => items.map(({ path }) => path)));
    return Object.keys(this.#memory.value.items).filter(
      (path) => !wanted.has(path) && projects.has(projectOf(path)),
    );
  }

  async remove(path: string): Promise<void> {
    const { ctx, things } = this.#roam;
    const { project, thing, once, before } = this.#memory.value.items[path]!;
    if (!once && before === undefined) await things.remove({ thing }, ctx);
    if (before !== undefined && (await things.kindOf({ thing }, ctx)) !== null)
      await handlerAt(path).change(this.#roam, { workspace: project, thing }, before);
    await this.#memory.change((draft) => {
      delete draft.items[path];
    }, ctx);
  }

  /** Nothing from an earlier project on this path, that somebody deleted. */
  #lastTime(path: string, project: WorkspaceId): RememberedItem | undefined {
    const last = this.#memory.value.items[path];
    return last?.project === project ? last : undefined;
  }

  async #valueOf({ value }: Item, project: WorkspaceId): ReturnType<Resolve> {
    return typeof value === "function" ? value(project, this.#access) : { value };
  }

  async #existing({ single, kind }: Handler, project: WorkspaceId): Promise<ThingId | undefined> {
    if (!single) return undefined;
    if (project === this.#roam.pi) return this.#roam.one(kind);
    return (await this.#roam.rows(project, kind, "here"))[0]?.thing;
  }

  async #before(handler: Handler, target: Target, last?: RememberedItem): Promise<JsonValue> {
    if (last?.thing === target.thing && last.before !== undefined) return last.before;
    return handler.read(this.#roam, target);
  }
}
