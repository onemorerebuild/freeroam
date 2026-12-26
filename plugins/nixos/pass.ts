// Goes through the plan once, and makes Roam the way it says.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Access, LISTS } from "./access.ts";
import { Items } from "./items.ts";
import type { Memory } from "./memory.ts";
import { parentOf } from "./path.ts";
import type { Level, Plan, Problem } from "./plan.ts";
import { Projects } from "./projects.ts";
import { Roam, type ServerCtx } from "./roam.ts";

export type Result = { readonly done: readonly string[]; readonly problems: readonly Problem[] };

export async function pass(
  plan: Plan,
  memory: Memory,
  isCurrent: () => boolean,
  ctx: ServerCtx,
): Promise<Result | undefined> {
  const run = new Pass(plan, await Roam.for(ctx), memory);
  for (const step of run.steps()) {
    if (!isCurrent()) return undefined;
    await step();
  }
  return run.result;
}

class Pass {
  readonly #plan: Plan;
  readonly #access: Access;
  readonly #projects: Projects;
  readonly #items: Items;
  readonly #opened: Map<string, WorkspaceId>;
  readonly #problems: Problem[];

  constructor(plan: Plan, roam: Roam, memory: Memory) {
    this.#plan = plan;
    this.#access = new Access(roam);
    this.#projects = new Projects(roam, memory, this.#access);
    this.#items = new Items(roam, memory, this.#access);
    this.#opened = new Map([["", roam.pi]]);
    this.#problems = [...plan.problems];
  }

  *steps(): Generator<() => Promise<unknown>> {
    const making = this.#projects.unfinished;
    if (making !== null)
      yield () => this.#attempt(making.path, () => this.#projects.recover(making));
    // The machines are described at the top, and a project can be on one.
    const [top, ...projects] = this.#plan.levels;
    yield () => this.#fill(top!);
    // First all projects: until this is done, what is new above is on everywhere.
    for (const project of projects) yield () => this.#open(project);
    for (const project of projects) yield () => this.#fill(project);
    for (const path of this.#items.leftovers(this.#plan))
      yield () => this.#attempt(path, () => this.#items.remove(path));
    for (const path of this.#projects.leftovers(this.#plan))
      yield () => this.#attempt(path, () => this.#projects.archive(path));
  }

  get result(): Result {
    return { done: [...this.#opened.keys()], problems: this.#problems };
  }

  async #open(level: Level): Promise<void> {
    const { path, lists } = level;
    const parent = this.#opened.get(parentOf(path));
    if (parent === undefined) {
      this.#problems.push({ path, text: "waits for the project above it" });
      return;
    }
    await this.#attempt(path, () => this.#projects.makeFolder(level));
    const project = await this.#attempt(path, () => this.#projects.open(level, parent));
    if (project === undefined) return;
    this.#opened.set(path, project);
    for (const list of LISTS)
      await this.#attempt(`${path}/${list}`, () => this.#access.limit(project, list, lists[list]));
  }

  async #fill({ path, items }: Level): Promise<void> {
    const project = this.#opened.get(path);
    if (project === undefined) return;
    for (const item of items) await this.#attempt(item.path, () => this.#items.put(item, project));
  }

  async #attempt<T>(path: string, step: () => Promise<T>): Promise<T | undefined> {
    try {
      return await step();
    } catch (error) {
      this.#problems.push({ path, text: (error as Error).message });
      return undefined;
    }
  }
}
