import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { until, Workspace, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { Access } from "../access.ts";
import type { Memory, Remembered } from "../memory.ts";
import { planOf } from "../plan.ts";
import { Projects } from "../projects.ts";
import { MADE_BY, Roam } from "../roam.ts";
import { TestRoam } from "./roam.ts";

let roam: TestRoam;
beforeEach(async () => {
  roam = await TestRoam.start();
});
afterEach(() => roam.close());

const folderOf = async (...names: string[]) => {
  const { location } = await roam.session(...names);
  return location?.kind === "folder" ? location.location.folder : undefined;
};
const isArchived = (workspace: WorkspaceId) =>
  roam.run(async (ctx) => {
    const [state] = await (await ctx.get(Things, {})).archivedOf({ workspaces: [workspace] }, ctx);
    return state?.archived;
  });

it("makes projects in projects", async () => {
  const problems = await roam.write({
    projects: { work: { projects: { website: {}, infra: {} } }, personal: {} },
  });
  assert.deepEqual(problems, []);
  await roam.project("work", "website");
  await roam.project("work", "infra");
  await roam.project("personal");
});

it("puts each project in the folder above it, unless it says where", async () => {
  const problems = await roam.write({
    projects: { work: { folder: "clients", projects: { website: {} } } },
  });
  assert.deepEqual(problems, []);
  assert.equal(await folderOf("work"), join(roam.folder, "clients"));
  assert.equal(await folderOf("work", "website"), join(roam.folder, "clients", "website"));
  assert.equal(existsSync("clients"), false);
});

it("hides a private project", async () => {
  const isPrivate = async () => {
    const workspace = await roam.project("work");
    return roam.run(async (ctx) => {
      const { info } = await ctx.get(Workspace, { workspace });
      const now = await until(info, ({ present }) => present, ctx);
      return now.present && now.private;
    });
  };
  assert.deepEqual(await roam.write({ projects: { work: { private: true } } }), []);
  assert.equal(await isPrivate(), true);
  assert.deepEqual(await roam.write({ projects: { work: {} } }), []);
  assert.equal(await isPrivate(), false);
});

it("does not make a project on a machine that is not there, and goes on with the rest", async () => {
  const problems = await roam.write({
    projects: { work: { machines: ["missing"], projects: { website: {} } }, personal: {} },
  });
  assert.deepEqual(problems, [
    'work: there is no "missing"',
    "work/website: waits for the project above it",
  ]);
  await roam.project("personal");
  assert.deepEqual(readdirSync(roam.folder), ["personal"]);
});

it("archives a project that is gone, and brings it back", async () => {
  const file = (text: string) => ({ projects: { work: { documents: { Rules: text } } } });
  await roam.write(file("one"));
  const work = await roam.project("work");
  assert.deepEqual(await roam.write({ projects: {} }), []);
  assert.equal(await isArchived(work), true);
  assert.deepEqual(await roam.write(file("two")), []);
  assert.equal(await roam.project("work"), work);
  const text = await roam.thing(
    work,
    DocumentKind,
    async (ref, ctx) => (await ref.readText!({}, ctx)).markdown,
  );
  assert.equal(text, "two");
});

it("starts again with a project that somebody deleted", async () => {
  const file = { projects: { work: { documents: { Notes: { text: "start", once: true } } } } };
  await roam.write(file);
  const workspace = await roam.project("work");
  await roam.run(async (ctx) => {
    const { pi } = await Roam.for(ctx);
    const above = withTicks(await ctx.get(Workspace, { workspace: pi }), "move")!;
    await above.removeWorkspace({ workspace }, ctx);
  });
  await roam.restart();
  assert.deepEqual(await roam.check(), []);
  assert.deepEqual(await roam.on(await roam.project("work"), DocumentKind.name), ["Notes"]);
});

it("does not make a project twice after a crash", async () => {
  const value: Remembered = { projects: {}, items: {}, making: null };
  let crash = true;
  const memory: Memory = {
    value,
    change: async (edit) => {
      if (crash && value.making !== null) throw new Error("crash");
      edit(value);
    },
  };
  const plan = planOf({ folder: roam.folder, projects: { work: { folder: "/" } } }, "/");
  await roam.run(async (ctx) => {
    const server = await Roam.for(ctx);
    const projects = new Projects(server, memory, new Access(server));
    // Somebody else has a project with this name already.
    const theirs = { workspace: server.pi, name: "work", input: { folder: "/" } };
    await makeWorkspace(server.things, Project, { ...theirs, by: MADE_BY }, ctx);

    await assert.rejects(projects.open(plan.levels[1]!, server.pi), /crash/);
    crash = false;
    await projects.recover(projects.unfinished!);
    await projects.open(plan.levels[1]!, server.pi);

    const { children } = await server.workspace(server.pi);
    const { rows } = await until(children, () => true, ctx);
    assert.equal(rows.length, 2);
    assert.equal(value.projects["/projects/work"], rows.map((row) => row.workspace).sort()[1]);
  });
});
