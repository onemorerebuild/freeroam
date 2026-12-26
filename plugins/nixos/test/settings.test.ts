import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { until } from "@earendil-works/pi-roam/v1";
import { BoardKind } from "@earendil-works/pi-roam/v1/canvas";
import { Machine } from "@earendil-works/pi-roam/v1/environments";
import { CodemodeKind, type ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { SkillsKind } from "@earendil-works/pi-roam/v1/prompt";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { PublicAddressKind } from "@earendil-works/pi-roam/v1/public-address";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { SshHost } from "@earendil-works/pi-roam/v1/ssh";
import { SubagentToolsKind } from "@earendil-works/pi-roam/v1/subagents";
import { TerminalToolsKind } from "@earendil-works/pi-roam/v1/terminals";
import { CodingToolsKind } from "@earendil-works/pi-roam/v1/tools";
import { HANDLERS } from "../settings/index.ts";
import { ACCOUNT, HOST_KEY, TestRoam } from "./roam.ts";

let roam: TestRoam;
beforeEach(async () => {
  roam = await TestRoam.start({
    "models.json": { providers: { local: ACCOUNT, other: ACCOUNT } },
  });
});
afterEach(() => roam.close());

it("switches tools off, and on again further down", async () => {
  const problems = await roam.write({
    tools: { subagents: false },
    projects: {
      work: {
        tools: { bash: false, terminals: false, codemode: false },
        projects: {
          infra: { tools: { bash: true, terminals: true, subagents: true } },
          website: {},
        },
      },
    },
  });
  assert.deepEqual(problems, []);
  const off = async (...names: string[]) =>
    roam.thing(await roam.project(...names), CodingToolsKind, (ref, ctx) =>
      until(ref.disabled!, () => true, ctx),
    );
  assert.deepEqual(await off(), []);
  assert.deepEqual(await off("work"), ["bash"]);
  assert.deepEqual(await off("work", "website"), ["bash"]);
  assert.deepEqual(await off("work", "infra"), []);
  for (const [names, isOn] of [
    [["work"], false],
    [["work", "infra"], true],
  ] as const) {
    const project = await roam.project(...names);
    const terminals = await roam.thing(project, TerminalToolsKind, (ref, ctx) =>
      until(ref.disabled!, () => true, ctx),
    );
    assert.equal(terminals.length === 0, isOn);
    const subagents = await roam.thing(project, SubagentToolsKind, (ref, ctx) =>
      until(ref.enabled!, () => true, ctx),
    );
    assert.equal(subagents, isOn);
  }
  const codemode = await roam.thing(await roam.project("work"), CodemodeKind, (ref, ctx) =>
    until(ref.enabled!, () => true, ctx),
  );
  assert.equal(codemode, false);
});

it("starts a session with the model and in the folder of the project", async () => {
  const problems = await roam.write({
    session: { model: "local/m1", thinking: "high" },
    projects: {
      work: {
        ai: ["other"],
        session: { model: "other/m2", shared: false },
        projects: { website: {} },
      },
      personal: {},
    },
  });
  assert.deepEqual(problems, []);
  const website = await roam.session("work", "website");
  assert.equal(website.model?.model, "m2");
  assert.equal(website.shared, false);
  assert.deepEqual(
    website.location?.kind === "folder" && website.location.location.folder,
    join(roam.folder, "work", "website"),
  );
  const { model } = await roam.session("personal");
  assert.deepEqual([model?.model, model?.thinking], ["m1", "high"]);
  assert.deepEqual(await roam.on(await roam.project("work", "website"), ModelProvider.name), [
    "other",
  ]);
});

it("starts with what Roam has at the top when the file does not say it", async () => {
  await roam.write({});
  const provider = (await roam.rows(await roam.project(), ModelProvider.name)).find(
    ({ name }) => name === "local",
  )!.thing;
  await roam.thing(await roam.project(), SessionDefaultsKind, (ref, ctx) => {
    const model = { provider, model: "m1", thinking: "low" } as unknown as ModelChoice;
    return ref.setFields!({ model, shared: false }, ctx);
  });
  const problems = await roam.write({
    projects: { work: { session: { thinking: "high" } }, personal: {} },
  });
  assert.deepEqual(problems, []);
  const { model, shared } = await roam.session("work");
  assert.deepEqual([model?.model, model?.thinking, shared], ["m1", "high", false]);
  assert.equal((await roam.session("personal")).model?.thinking, "low");
});

it("makes nothing that the file does not say", async () => {
  await roam.write({ tools: { bash: false }, files: { skills: false }, projects: { work: {} } });
  const work = await roam.project("work");
  const kinds = [...new Set(HANDLERS.map(({ kind }) => kind))];
  const rows = await Promise.all(kinds.map((kind) => roam.rows(work, kind)));
  const own = rows.flat().filter(({ from }) => from === null);
  assert.deepEqual(
    own.map(({ name }) => name),
    ["Session defaults"],
  );
});

it("puts documents, boards and widgets in a project", async () => {
  const problems = await roam.write({
    projects: {
      work: {
        documents: { Rules: "# Rules\n" },
        boards: ["Sketch"],
        widgets: { Clock: "<p>12:00</p>" },
        files: { skills: false },
      },
    },
  });
  assert.deepEqual(problems, []);
  const work = await roam.project("work");
  const rules = await roam.thing(
    work,
    DocumentKind,
    async (ref, ctx) => (await ref.readText!({}, ctx)).markdown,
  );
  assert.equal(rules, "# Rules\n");
  const clock = await roam.thing(
    work,
    WidgetKind,
    async (ref, ctx) => (await ref.readVersion!({}, ctx)).html,
  );
  assert.equal(clock, "<p>12:00</p>");
  assert.deepEqual(await roam.on(work, BoardKind.name), ["Sketch"]);
  const skills = await roam.thing(work, SkillsKind, (ref, ctx) =>
    until(ref.project!, () => true, ctx),
  );
  assert.equal(skills, false);
});

it("knows machines, and which projects have them", async () => {
  const problems = await roam.write({
    machines: { build: { host: "build.example.com", user: "roam", key: "/run/keys/build" } },
    projects: {
      work: { machines: ["this-device", "build"] },
      personal: { machines: ["this-device"] },
    },
  });
  assert.deepEqual(problems, []);
  const address = await roam.thing(await roam.project(), SshHost, (ref, ctx) =>
    until(ref.address!, () => true, ctx),
  );
  assert.deepEqual(address, { host: "build.example.com", user: "roam" });
  const on = async (name: string) => roam.on(await roam.project(name), Machine.name);
  assert.deepEqual(await on("work"), ["This device", "build"]);
  assert.deepEqual(await on("personal"), ["This device"]);
});

it("changes the address of a machine", async () => {
  const addressOf = async () =>
    roam.thing(await roam.project(), SshHost, (ref, ctx) => until(ref.address!, () => true, ctx));
  await roam.write({ machines: { build: { host: "old.example.com" } } });
  assert.deepEqual(await addressOf(), { host: "old.example.com" });
  // Roam wants to know the host keys of a new address.
  const moved = { host: "new.example.com", port: 2222 };
  const problems = await roam.write({ machines: { build: moved } });
  assert.match(problems.join(), /^machines\/build: .*without trusted host keys$/);
  assert.deepEqual(
    await roam.write({ machines: { build: { ...moved, hostKeys: [HOST_KEY] } } }),
    [],
  );
  assert.deepEqual(await addressOf(), moved);
  // Without keys in the file, the ones in Roam stay, and so does the connection.
  const before = await roam.quiet();
  assert.deepEqual(await roam.write({ machines: { build: moved } }), []);
  assert.equal(await roam.quiet(), before);
});

it("keeps the order of its own addresses", async () => {
  const hosts = async () =>
    roam.thing(await roam.project(), PublicAddressKind, (ref, ctx) =>
      until(ref.hosts!, () => true, ctx),
    );
  for (const domains of [
    ["one.example.com", "two.example.com"],
    ["two.example.com", "one.example.com"],
  ]) {
    assert.deepEqual(await roam.write({ domains }), []);
    assert.deepEqual(await hosts(), domains);
  }
});
