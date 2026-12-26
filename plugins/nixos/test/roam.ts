import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  type Contract,
  type Ctx,
  BACKGROUND_CONTEXT as context,
  type JsonValue,
  type KindName,
  type ParamsOf,
  type PiRoamPrincipal,
  type Reference,
  ThingsList,
  until,
  Workspace,
  type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { type SessionDefaults, SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { type TestServer, testServer, within } from "@earendil-works/pi-roam/v1/testing";

const PLUGIN = join(import.meta.dirname, "..");

export const SERVER = { command: process.execPath, args: ["--version"] };
export const ACCOUNT = {
  baseUrl: "http://127.0.0.1:9/v1",
  api: "openai-completions",
  apiKey: "x",
  models: ["m1", "m2"].map((id) => ({ id, reasoning: true })),
};

export const HOST_KEY =
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl";

export class TestRoam {
  server: TestServer;
  readonly folder: string;

  private constructor(server: TestServer, folder: string) {
    this.server = server;
    this.folder = folder;
  }

  /** `admin` is in place of `/etc/pi`. */
  static async start(files: Record<string, JsonValue> = {}, admin?: string): Promise<TestRoam> {
    const options = { plugins: [PLUGIN], recording: "recorded" as const };
    const server = await testServer(
      admin === undefined ? options : { ...options, admin: { folder: admin } },
      context,
    );
    const roam = new TestRoam(server, mkdtempSync(join(tmpdir(), "pi-roam-nixos-")));
    for (const [name, value] of Object.entries(files)) roam.save(name, value);
    // So what is in those files is there before a test starts.
    await roam.check();
    return roam;
  }

  run<T>(step: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
    return this.server.host.root(step, context);
  }

  save(name: string, value: JsonValue): void {
    this.saveText(name, JSON.stringify(value));
  }

  saveText(name: string, text: string): void {
    writeFileSync(join(this.server.dataDir, name), text);
  }

  /** Gives what went wrong. */
  async write(file: Record<string, JsonValue>): Promise<string[]> {
    this.save("nixos.json", { folder: this.folder, ...file });
    return this.check();
  }

  async check(): Promise<string[]> {
    const { config } = (await this.server.host.registry(ServerRuntime, context)).value;
    const { files } = await config.check(within("the file in Roam", context));
    const mine = files.find(({ name }) => name === "nixos.json");
    if (mine === undefined) throw new Error("the plugin has no file");
    return [
      ...mine.problems.map(({ text }) => text),
      ...mine.entries.filter(({ status }) => status !== "applied").map(({ text }) => text),
    ];
  }

  async project(...names: string[]): Promise<WorkspaceId> {
    return this.run(async (ctx) => {
      let at = await (await ctx.get(Things, {})).pi({}, ctx);
      for (const name of names) {
        const { children } = await ctx.get(Workspace, { workspace: at });
        const row = (await until(children, () => true, ctx)).rows.find(
          (child) => child.name === name,
        );
        if (row === undefined) throw new Error(`there is no project ${names.join("/")}`);
        at = row.workspace;
      }
      return at;
    });
  }

  /** Its own and from above, the nearest last. */
  async rows(workspace: WorkspaceId, kind: KindName) {
    return this.run(async (ctx) => {
      const { list } = await ctx.get(ThingsList, { workspace, kind, from: "" });
      return (await until(list, () => true, ctx)).rows;
    });
  }

  async onlyOn(workspace: WorkspaceId, kind: KindName, names: readonly string[]): Promise<void> {
    await this.run(async (ctx) => {
      const { list } = await ctx.get(ThingsList, { workspace, kind, from: "" });
      const isRight = ({ rows }: { rows: readonly { name: string; hidden: boolean }[] }) =>
        isDeepStrictEqual(
          rows.filter(({ hidden }) => !hidden).map(({ name }) => name),
          names,
        );
      await until(list, isRight, within(`only ${names.join(", ")} on`, ctx));
    });
  }

  /** How often Roam wrote, once it stops. */
  async quiet(): Promise<number> {
    for (let last = -1; ;) {
      const commits = this.server.count("chord.store.commits");
      if (commits === last) return commits;
      last = commits;
      await new Promise((done) => setTimeout(done, 50));
    }
  }

  async on(workspace: WorkspaceId, kind: KindName): Promise<string[]> {
    const rows = await this.rows(workspace, kind);
    return rows.flatMap(({ name, hidden }) => (hidden ? [] : [name])).sort();
  }

  async thing<C extends Contract, T>(
    workspace: WorkspaceId,
    Kind: { readonly name: KindName; readonly contract: C },
    read: (ref: Reference<C>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
    name?: string,
  ): Promise<T> {
    return this.run(async (ctx) => {
      const { list } = await ctx.get(ThingsList, { workspace, kind: Kind.name, from: "" });
      const isIt = (row: { name: string }) => name === undefined || row.name === name;
      // Roam makes its own a moment after its first start.
      const { rows } = await until(
        list,
        (now) => now.rows.some(isIt),
        within(name ?? Kind.name, ctx),
      );
      const { thing } = rows.findLast(isIt)!;
      return read(await ctx.get(Kind.contract, { workspace, thing } as ParamsOf<C>), ctx);
    });
  }

  async session(...names: string[]): Promise<SessionDefaults> {
    return this.thing(await this.project(...names), SessionDefaultsKind, (ref, ctx) =>
      until(ref.defaults!, () => true, ctx),
    );
  }

  async restart(): Promise<void> {
    this.server = await this.server.restart(context);
  }

  async close(): Promise<void> {
    await this.server.close(context);
    rmSync(this.folder, { recursive: true, force: true });
  }
}
