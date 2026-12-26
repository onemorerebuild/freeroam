import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import {
  BACKGROUND_CONTEXT as context,
  type Ctx,
  type PiRoamPrincipal,
  until,
} from "@earendil-works/pi-roam/v1";
import { BackupKind } from "@earendil-works/pi-roam/v1/backup";
import { Things } from "@earendil-works/pi-roam/v1/server";
import {
  owner,
  person,
  TEST_MODEL_PROVIDER,
  type TestServer,
  testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { Restart } from "../contract.server.ts";
import { RestartBar, type Status } from "../contract.ts";
import { waitUntil } from "../wait.ts";
import { work } from "./work.ts";

const PLUGINS = [TEST_MODEL_PROVIDER, join(import.meta.dirname, "..")];
// `node --test` writes a report at this signal.
process.report.reportOnSignal = false;
delete process.env.SYSTEMD_EXEC_PID;

let etc: string;
let server: TestServer;
let restarts: number;
beforeEach(() => {
  etc = mkdtempSync(join(tmpdir(), "pi-roam-restart-"));
  restarts = 0;
});
afterEach(async () => {
  await server.close(context);
  rmSync(etc, { recursive: true, force: true });
});

async function start(): Promise<void> {
  const supervised = ({ kind }: { kind: string }) => {
    if (kind === "restart") restarts++;
  };
  server = await testServer({ plugins: PLUGINS, admin: { folder: etc }, supervised }, context);
  await becomes("running");
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const run = <T>(step: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => server.host.root(step, context);
const signal = () => process.kill(process.pid, "SIGUSR2");

const becomes = <K extends Status["kind"]>(kind: K, isIt: (now: Status) => boolean = () => true) =>
  run(async (ctx) => {
    const { status } = await ctx.get(Restart, {});
    const now = await until(status, (now) => now.kind === kind && isIt(now), ctx);
    return now as Extract<Status, { kind: K }>;
  });

async function restarted(): Promise<void> {
  while (restarts === 0) await pause(20);
}

it("restarts after a signal", async () => {
  await start();
  signal();
  await restarted();
  assert.equal(restarts, 1);
});

it("waits until no session is working", async () => {
  await start();
  const isAnswered = await work(server, "sleep 3");
  signal();
  await becomes("waiting", (now) => now.kind === "waiting" && now.working === 1);
  await restarted();
  assert.equal(await isAnswered(), true);
});

it("does not wait when an owner says so", async () => {
  await start();
  const isAnswered = await work(server, "sleep 20");
  signal();
  const client = await server.client(await owner(server, context), context);
  await client.root(async (ctx) => (await ctx.get(RestartBar, {})).now(ctx), context);
  await restarted();
  assert.equal(await isAnswered(), false);
});

it("does not restart later when an owner was told that it cannot", async () => {
  await start();
  await work(server, "sleep 3");
  signal();
  writeFileSync(join(etc, "pi.json"), JSON.stringify({ plugins: { sources: "broken" } }));
  await run(async (ctx) => (await ctx.get(Restart, {})).now(ctx));
  await becomes("refused");
  rmSync(join(etc, "pi.json"));
  await pause(7000);
  assert.equal(restarts, 0);
  signal();
  await restarted();
});

it("is only for owners", async () => {
  await start();
  const client = await server.client(await person(server, { name: "Guest" }, context), context);
  await assert.rejects(
    client.root((ctx) => ctx.get(RestartBar, {}), context),
    /the owner's only/,
  );
});

it("takes a signal from another plugin", async () => {
  await start();
  await work(server, "sleep 2");
  await run(async (ctx) => (await ctx.get(Restart, {})).ask({ why: "a new theme" }, ctx));
  assert.equal((await becomes("waiting")).why, "a new theme");
  await restarted();
});

it("waits while a backup is put back", async () => {
  await start();
  const { restore } = await run(async (ctx) =>
    (await ctx.get(Things, {})).beginRestore({ kind: BackupKind.name }, ctx),
  );
  signal();
  await pause(500);
  assert.equal(restarts, 0);
  await run(async (ctx) => (await ctx.get(Things, {})).endRestore({ restore }, ctx));
  await restarted();
});

it("looks again after the check, and waits when a session started meanwhile", async () => {
  const quiet = [false, true, false, true, true];
  let checks = 0;
  const problem = await waitUntil(
    async () => quiet.shift()!,
    async () => void checks++,
    async () => {},
  );
  assert.deepEqual([problem, checks, quiet], [undefined, 2, []]);
});

it("keeps Pi Roam running when nothing starts it again", async () => {
  server = await testServer({ plugins: PLUGINS }, context);
  await becomes("running");
  signal();
  assert.equal((await becomes("refused")).why, "nothing starts it again after a stop");
});

it("keeps Pi Roam running when it would not start again", async () => {
  await start();
  writeFileSync(join(etc, "pi.json"), JSON.stringify({ plugins: { sources: "broken" } }));
  signal();
  await becomes("refused");
  assert.equal(restarts, 0);
  rmSync(join(etc, "pi.json"));
  signal();
  await restarted();
});
