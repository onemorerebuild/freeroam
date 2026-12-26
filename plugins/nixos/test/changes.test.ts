import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import {
  type KindName,
  type ThingId,
  until,
  Workspace,
  withTicks,
} from "@earendil-works/pi-roam/v1";
import { BackupKind } from "@earendil-works/pi-roam/v1/backup";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { PublicAddressKind } from "@earendil-works/pi-roam/v1/public-address";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { CodingToolsKind } from "@earendil-works/pi-roam/v1/tools";
import { MADE_BY } from "../roam.ts";
import { ACCOUNT, HOST_KEY, TestRoam } from "./roam.ts";

let roam: TestRoam;
beforeEach(async () => {
  roam = await TestRoam.start({ "models.json": { providers: { local: ACCOUNT } } });
});
afterEach(() => roam.close());

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const toolsOff = async (...names: string[]) =>
  roam.thing(await roam.project(...names), CodingToolsKind, (ref, ctx) =>
    until(ref.disabled!, () => true, ctx),
  );
const read = async (name: string) =>
  roam.thing(
    await roam.project("work"),
    DocumentKind,
    async (ref, ctx) => (await ref.readText!({}, ctx)).markdown,
    name,
  );
const type = async (name: string, markdown: string) =>
  roam.thing(
    await roam.project("work"),
    DocumentKind,
    (ref, ctx) => ref.writeText!({ markdown }, ctx),
    name,
  );

it("changes and removes settings", async () => {
  await roam.write({
    tools: { bash: false },
    projects: { work: { instructions: { One: "1", Two: "2" }, widgets: { Clock: "12:00" } } },
  });
  const work = await roam.project("work");
  const problems = await roam.write({
    projects: { work: { instructions: { One: "changed" }, widgets: { Clock: "13:00" } } },
  });
  assert.deepEqual(problems, []);
  const clock = await roam.thing(
    work,
    WidgetKind,
    async (ref, ctx) => (await ref.readVersion!({}, ctx)).html,
  );
  assert.equal(clock, "13:00");
  assert.equal(await roam.project("work"), work);
  assert.deepEqual(await roam.on(work, InstructionsKind.name), ["One"]);
  const text = await roam.thing(work, InstructionsKind, (ref, ctx) =>
    until(ref.text!, () => true, ctx),
  );
  assert.equal(text, "changed");
  assert.deepEqual(await toolsOff(), []);
});

it("puts back what Roam had when the file no longer says it", async () => {
  const hosts = async () =>
    roam.thing(await roam.project(), PublicAddressKind, (ref, ctx) =>
      until(ref.hosts!, () => true, ctx),
    );
  // Twice: the second time it finds its own values there.
  for (const model of ["m1", "m2"]) {
    const problems = await roam.write({
      domains: [`${model}.example.com`],
      session: { model: `local/${model}` },
      projects: { work: { session: { shared: false } } },
    });
    assert.deepEqual(problems, []);
    assert.deepEqual(await hosts(), [`${model}.example.com`]);
    assert.equal((await roam.session()).model?.model, model);
    assert.equal((await roam.session("work")).shared, false);
  }
  assert.deepEqual(await roam.write({ projects: { work: {} } }), []);
  assert.deepEqual(await hosts(), []);
  assert.equal((await roam.session()).model, null);
  assert.equal((await roam.session("work")).shared, true);
});

it("takes over what somebody made there, and gives it back", async () => {
  await roam.write({ projects: { work: {} } });
  const work = await roam.project("work");
  const theirs = await roam.run(async (ctx) => {
    const input = { disabled: ["edit" as const] };
    const tools = { workspace: work, name: "Mine", input, by: MADE_BY };
    return (await makeThing(await ctx.get(Things, {}), CodingToolsKind, tools, ctx)).thing;
  });
  assert.deepEqual(await roam.write({ projects: { work: { tools: { bash: false } } } }), []);
  assert.deepEqual(await toolsOff("work"), ["bash"]);
  assert.deepEqual(await roam.write({ projects: { work: {} } }), []);
  assert.deepEqual(await toolsOff("work"), ["edit"]);
  assert.equal(await thingOf("Mine", CodingToolsKind.name), theirs);
});

it("leaves a document alone that was only the start", async () => {
  const file = (text: string) => ({
    projects: { work: { documents: { Notes: { text, once: true }, Rules: text } } },
  });
  await roam.write(file("one"));
  await type("Notes", "mine");
  assert.deepEqual(await roam.write(file("two")), []);
  assert.equal(await read("Notes"), "mine");
  assert.equal(await read("Rules"), "two");
});

it("never throws away what somebody wrote in a document that is theirs now", async () => {
  const file = (document: string | { text: string; once: boolean }) => ({
    projects: { work: { documents: { Notes: document } } },
  });
  await roam.write(file("start"));
  await roam.write(file({ text: "start", once: true }));
  await type("Notes", "mine");
  assert.deepEqual(await roam.write({ projects: { work: {} } }), []);
  assert.equal(await read("Notes"), "mine");
});

it("takes the file in /etc/pi before its own", async () => {
  const etc = mkdtempSync(join(tmpdir(), "pi-roam-nixos-"));
  const write = (text: string) => writeFileSync(join(etc, "nixos.json"), text);
  write(JSON.stringify({ folder: etc, projects: { work: {} } }));
  const machine = await TestRoam.start({}, etc);
  try {
    assert.deepEqual(await machine.write({ projects: { personal: {} } }), []);
    const work = await machine.project("work");
    await assert.rejects(machine.project("personal"));
    // Broken is not the same as gone, also when Roam has never read it.
    write("{ broken");
    await machine.restart();
    assert.notDeepEqual(await machine.check(), []);
    assert.equal(await machine.project("work"), work);
    await assert.rejects(machine.project("personal"));
  } finally {
    await machine.close();
    rmSync(etc, { recursive: true, force: true });
  }
});

it("waits while a backup is put back", async () => {
  const { restore } = await roam.run(async (ctx) =>
    (await ctx.get(Things, {})).beginRestore({ kind: BackupKind.name }, ctx),
  );
  const written = roam.write({ projects: { work: {} } });
  // Longer than server.ts waits with a report.
  await pause(1200);
  await assert.rejects(roam.project("work"));
  await roam.run(async (ctx) => (await ctx.get(Things, {})).endRestore({ restore }, ctx));
  assert.deepEqual(await written, []);
  await roam.project("work");
});

it("changes nothing while the file is broken", async () => {
  await roam.write({ projects: { work: { documents: { Rules: "one" } } } });
  const work = await roam.project("work");
  roam.saveText("nixos.json", "{ broken");
  assert.notDeepEqual(await roam.check(), []);
  assert.equal(await roam.project("work"), work);
  assert.equal(await read("Rules"), "one");
});

it("goes on with the other projects when one has a mistake", async () => {
  await roam.write({ projects: { work: { documents: { Rules: "one" } }, personal: {} } });
  const problems = await roam.write({
    projects: { work: { tools: { bahs: false } }, personal: { instructions: { New: "yes" } } },
  });
  assert.deepEqual(problems, ["work: /tools/bahs: unknown field"]);
  assert.equal(await read("Rules"), "one");
  assert.deepEqual(await roam.on(await roam.project("personal"), InstructionsKind.name), ["New"]);
});

it("keeps what somebody else changes at the same moment", async () => {
  const file = (model: string) => ({ projects: { work: { session: { model } } } });
  await roam.write(file("local/m1"));
  const work = await roam.project("work");
  for (let round = 0; round < 40; round++) {
    const opensWith = (round % 2 === 0 ? "pi.home.app" : null) as never;
    const written = roam.write(file(round % 2 === 0 ? "local/m2" : "local/m1"));
    await pause(round % 10);
    await roam.thing(work, SessionDefaultsKind, (ref, ctx) => ref.setFields!({ opensWith }, ctx));
    await written;
    assert.equal((await roam.session("work")).opensWith, opensWith);
  }
});

it("stops with an old file as soon as there is a new one", async () => {
  const many = Array.from({ length: 400 }, (_, index) => [`p${index}`, {}]);
  roam.save("nixos.json", { folder: roam.folder, projects: Object.fromEntries(many) });
  while (readdirSync(roam.folder).length < 5) await pause(5);
  assert.deepEqual(await roam.write({ projects: { work: {} } }), []);
  assert.ok(readdirSync(roam.folder).length < 200);
});

it("writes nothing when nothing changed", async () => {
  const file = {
    domains: ["b.example.com", "a.example.com"],
    machines: { build: { host: "build.example.com", user: "roam", hostKeys: [HOST_KEY] } },
    tools: { bash: false, subagents: false, codemode: false, ports: false },
    files: { agents: false, skills: false, prompts: true },
    session: { model: "local/m1", shared: false },
    projects: {
      work: {
        ai: ["local"],
        mcp: [],
        machines: ["this-device"],
        tools: { bash: true, terminals: false },
        files: { skills: true },
        instructions: { Style: "short" },
        documents: { Rules: "one", Notes: { text: "start", once: true } },
        widgets: { Clock: "<p>12:00</p>" },
        boards: ["Sketch"],
        projects: { website: { private: true } },
      },
    },
  };
  assert.deepEqual(await roam.write(file), []);
  const before = await roam.quiet();
  roam.saveText("nixos.json", JSON.stringify({ folder: roam.folder, ...file }, null, 2));
  assert.deepEqual(await roam.check(), []);
  assert.equal(await roam.quiet(), before);
});

it("knows its projects after a restart, and puts back what was changed by hand", async () => {
  await roam.write({ projects: { work: { documents: { Rules: "one" } } } });
  const work = await roam.project("work");
  const rules = await thingOf("Rules", DocumentKind.name);
  await roam.run(async (ctx) => {
    const workspace = withTicks(await ctx.get(Workspace, { workspace: work }), "rename")!;
    await workspace.setName({ name: "renamed" }, ctx);
    await (await ctx.get(Things, {})).remove({ thing: rules }, ctx);
  });
  await roam.restart();
  assert.deepEqual(await roam.check(), []);
  assert.equal(await roam.project("work"), work);
  assert.equal(await read("Rules"), "one");
});

async function thingOf(name: string, kind: KindName): Promise<ThingId> {
  const work = await roam.project("work");
  return (await roam.rows(work, kind)).find((row) => row.name === name)!.thing;
}
