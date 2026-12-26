// Makes, renames and archives projects. It never deletes one.
import { mkdir } from "node:fs/promises";
import { until, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, uuidv7 } from "@earendil-works/pi-roam/v1/server";
import type { Access } from "./access.ts";
import type { Making, Memory } from "./memory.ts";
import { parentOf } from "./path.ts";
import type { Level, Plan } from "./plan.ts";
import { MADE_BY, type Roam, THIS_DEVICE, valueOf } from "./roam.ts";

export class Projects {
  readonly #roam: Roam;
  readonly #memory: Memory;
  readonly #access: Access;

  constructor(roam: Roam, memory: Memory, access: Access) {
    this.#roam = roam;
    this.#memory = memory;
    this.#access = access;
  }

  get unfinished(): Making | null {
    return this.#memory.value.making;
  }

  /** Finds the project again that was made just before a crash. */
  async recover({ path, name, parent, after }: Making): Promise<void> {
    const { children } = await this.#roam.workspace(parent);
    // Ids go up in time. An older project with this name is somebody else's.
    const made = (await valueOf(children, this.#roam.ctx)).rows.find(
      (child) => child.name === name && child.workspace > after,
    );
    await this.#memory.change((draft) => {
      if (made !== undefined) draft.projects[path] = made.workspace;
      draft.making = null;
    }, this.#roam.ctx);
  }

  /** Roam wants the folder to be there. On another machine that is up to you. */
  async makeFolder({ machine, folder }: Level): Promise<void> {
    if (machine === THIS_DEVICE) await mkdir(folder, { recursive: true });
  }

  async open(level: Level, parent: WorkspaceId): Promise<WorkspaceId> {
    const project = this.#memory.value.projects[level.path];
    const archived = project === undefined ? undefined : await this.#isArchived(project);
    if (project === undefined || archived === undefined) return this.#make(level, parent);
    if (archived) await this.#setArchived(parent, project, false);
    await this.#update(level, project);
    return project;
  }

  /** Not the projects inside one that is gone: those go along. */
  leftovers({ levels, unreadable }: Plan): string[] {
    const paths = new Set(levels.map(({ path }) => path));
    return Object.keys(this.#memory.value.projects).filter(
      (path) => !paths.has(path) && paths.has(parentOf(path)) && !unreadable.includes(path),
    );
  }

  async archive(path: string): Promise<void> {
    const { projects } = this.#memory.value;
    const project = projects[path]!;
    if ((await this.#isArchived(project)) === false)
      await this.#setArchived(projects[parentOf(path)] ?? this.#roam.pi, project, true);
  }

  async #make(
    { path, name, folder, machine, private: isPrivate }: Level,
    parent: WorkspaceId,
  ): Promise<WorkspaceId> {
    const { ctx, things } = this.#roam;
    await this.#memory.change((draft) => {
      draft.making = { path, name, parent, after: uuidv7() };
    }, ctx);
    const input = {
      folder,
      machine: await this.#access.machine(machine),
      // Otherwise Roam takes the one from above, which can be off here.
      model: null,
      private: isPrivate,
    };
    const project = { workspace: parent, name, input, by: MADE_BY };
    const { workspace } = await makeWorkspace(things, Project, project, ctx);
    await this.#memory.change((draft) => {
      draft.projects[path] = workspace;
      draft.making = null;
    }, ctx);
    return workspace;
  }

  async #update({ name, private: isPrivate }: Level, project: WorkspaceId): Promise<void> {
    const { ctx } = this.#roam;
    const workspace = await this.#roam.workspace(project);
    const info = await until(workspace.info, (now) => now.present, ctx);
    if (info.name !== name) await withTicks(workspace, "rename")!.setName({ name }, ctx);
    if (info.present && info.private !== isPrivate)
      await withTicks(workspace, "share")!.setPrivate({ private: isPrivate }, ctx);
  }

  /** `undefined` when somebody deleted it. */
  async #isArchived(project: WorkspaceId): Promise<boolean | undefined> {
    const { ctx, things } = this.#roam;
    const [state] = await things.archivedOf({ workspaces: [project] }, ctx);
    return state?.archived;
  }

  async #setArchived(parent: WorkspaceId, workspace: WorkspaceId, archived: boolean) {
    const above = withTicks(await this.#roam.workspace(parent), "move")!;
    await above.archiveWorkspace({ workspace, archived }, this.#roam.ctx);
  }
}
