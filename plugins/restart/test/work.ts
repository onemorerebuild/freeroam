import {
  BACKGROUND_CONTEXT as context,
  type Ctx,
  idOf,
  type PiRoamPrincipal,
  type SessionId,
  sessionOf,
  ThingsList,
  until,
  uuidv7,
  withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import {
  AgentConversation,
  AgentKind,
  SessionWorkspace,
} from "@earendil-works/pi-roam/v1/sessions";
import {
  callAnswer,
  ids,
  owner as ownerOf,
  type TestServer,
  testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

/** Lets an agent run `command`, and gives how to see whether its answer is there. */
export async function work(server: TestServer, command: string): Promise<() => Promise<boolean>> {
  const owner = await ownerOf(server, context);
  const run = <T>(step: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
    server.host.root(step, context);
  const home = await run(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx));
  const code = `return await tools.bash({ command: ${JSON.stringify(command)} })`;
  const script = [callAnswer("codemode", { code }), "The answer."];
  const provider = await testModelProvider(server, { workspace: home, by: owner, script }, context);
  const model = { provider, model: ids.model("faux-1"), thinking: "off" as const };
  const by = { kind: "person" as const, person: owner.person };
  const { workspace } = await run(async (ctx) => {
    const session = { workspace: home, name: "Work", input: { model }, by };
    return makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, session, ctx);
  });
  const client = await server.client(owner, context);
  await client.root(async (ctx) => {
    const send = withTicks(await conversationOf(sessionOf(workspace), ctx), "send")!;
    await send.submit({ parts: ["Go"], whenBusy: "steer", requestId: uuidv7() }, ctx);
  }, context);
  return () =>
    client.root(async (ctx) => {
      const read = withTicks(await conversationOf(sessionOf(workspace), ctx), "read")!;
      const { items } = await read.entries({ limit: 20, order: "descending" }, ctx);
      return JSON.stringify(items).includes("The answer.");
    }, context);
}

async function conversationOf(session: SessionId, ctx: Ctx<PiRoamPrincipal>) {
  const { list } = await ctx.get(ThingsList, {
    workspace: session,
    kind: AgentKind.name,
    from: "",
  });
  const { rows } = await until(list, (now) => now.rows.length > 0, ctx);
  const thing = idOf(AgentKind, rows[0]!)!;
  const agent = await ctx.get(AgentKind.contract, { workspace: session, thing });
  const conversation = (await until(agent.main, (main) => main !== null, ctx))!;
  return ctx.get(AgentConversation, { session, conversation });
}
