import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { Machine } from "@earendil-works/pi-roam/v1/environments";
import { McpServerKind } from "@earendil-works/pi-roam/v1/mcp";
import { InstructionsKind } from "@earendil-works/pi-roam/v1/prompt";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SshHost } from "@earendil-works/pi-roam/v1/ssh";
import { MADE_BY } from "../roam.ts";
import { ACCOUNT, SERVER, TestRoam } from "./roam.ts";

let roam: TestRoam;
beforeEach(async () => {
  roam = await TestRoam.start({
    "mcp.json": { mcpServers: { docs: SERVER, github: SERVER } },
    "models.json": { providers: { local: ACCOUNT, other: ACCOUNT } },
  });
});
afterEach(() => roam.close());

it("has on what a project names, and nothing else from above", async () => {
  const problems = await roam.write({
    instructions: { Everywhere: "one" },
    projects: {
      work: { mcp: ["docs"], instructions: { Work: "two" }, projects: { website: {} } },
      personal: {},
    },
  });
  assert.deepEqual(problems, []);
  const website = await roam.project("work", "website");
  assert.deepEqual(await roam.on(website, McpServerKind.name), ["docs"]);
  assert.deepEqual(await roam.on(website, InstructionsKind.name), ["Everywhere", "Work"]);
  const personal = await roam.project("personal");
  assert.deepEqual(await roam.on(personal, McpServerKind.name), ["docs", "github"]);
});

it("says what is wrong with a name, and leaves nothing on", async () => {
  const problems = await roam.write({
    projects: {
      work: { mcp: [], projects: { website: { mcp: ["docs"] } } },
      personal: { mcp: ["doks"] },
    },
  });
  assert.deepEqual(problems, [
    "work/website mcp: docs is off in the project above it",
    'personal mcp: there is no "doks"',
  ]);
  assert.deepEqual(await roam.on(await roam.project("personal"), McpServerKind.name), []);
});

it("switches off a server that comes later", async () => {
  await roam.write({ projects: { work: { mcp: ["docs"] } } });
  roam.save("mcp.json", { mcpServers: { docs: SERVER, later: SERVER } });
  await roam.onlyOn(await roam.project("work"), McpServerKind.name, ["docs"]);
});

it("switches off a machine that comes later", async () => {
  await roam.write({ projects: { work: { machines: ["this-device"] } } });
  await roam.run(async (ctx) => {
    const things = await ctx.get(Things, {});
    const machine = {
      workspace: await things.pi({}, ctx),
      name: "later",
      input: {
        address: { host: "later.example.com" },
        hostKeys: [],
        signIn: { kind: "system" as const },
      },
      by: MADE_BY,
    };
    await makeThing(things, SshHost, machine, ctx);
  });
  await roam.onlyOn(await roam.project("work"), Machine.name, ["This device"]);
});

it("does not complain about a server that comes a moment later", async () => {
  const problems = roam.write({ projects: { work: { mcp: ["new"] } } });
  await new Promise((done) => setTimeout(done, 200));
  roam.save("mcp.json", { mcpServers: { new: SERVER } });
  assert.deepEqual(await problems, []);
  assert.deepEqual(await roam.on(await roam.project("work"), McpServerKind.name), ["new"]);
});

it("does not start with a model that is off there", async () => {
  const problems = await roam.write({
    session: { model: "local/m1" },
    projects: {
      inherited: { ai: ["other"] },
      own: { ai: ["other"], session: { model: "local/m2" } },
      above: {
        ai: ["other"],
        projects: { below: { ai: ["local"], session: { model: "local/m1" } } },
      },
      unknown: { session: { model: "missing/m1" } },
    },
  });
  assert.deepEqual(problems, [
    "above/below ai: local is off in the project above it",
    "own session/model: local is off here",
    "above/below session/model: local is off here",
    'unknown session/model: there is no "missing"',
  ]);
  for (const names of [["inherited"], ["own"], ["above", "below"], ["unknown"]])
    assert.equal((await roam.session(...names)).model, null);
  assert.deepEqual(await roam.on(await roam.project("inherited"), ModelProvider.name), ["other"]);
});
