// Restarts Pi Roam after a signal, as soon as no session is working.
import {
  contribute,
  type Ctx,
  defineFacet,
  type PiRoamPrincipal,
  type SessionId,
  sleep,
  untilAborted,
} from "@earendil-works/pi-roam/v1";
import { admitOwner, ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { Restart } from "./contract.server.ts";
import { RestartBar, type Status } from "./contract.ts";
import { restartPlugin } from "./plugin.ts";
import { waitUntil } from "./wait.ts";

type ServerCtx = Ctx<PiRoamPrincipal>;

const EVERY = 2000;

export default defineFacet((host) => {
  host.serve(Restart, (_, own) => {
    const runtime = own.registry(ServerRuntime);
    const { restoring } = own.get(Things, {});
    const status = own.writable<Status>({ kind: "running" });
    const ask = (why: string | null) => {
      if (status.value.kind !== "waiting") status.set(statusFor(why, runtime.value));
    };
    const isQuiet = async (ctx: ServerCtx) => {
      const working = await countWorking(runtime.value, ctx);
      if (status.value.kind === "waiting") status.set({ ...status.value, working });
      return working === 0 && !restoring.value;
    };
    const finish = (problem: string | undefined) => {
      if (problem === undefined) stop(runtime.value);
      else status.set({ kind: "refused", why: problem });
    };

    own.onLive((ctx) => listen(() => ask(null), ctx));
    own.on(
      own.derive([status], ([{ kind }]) => kind),
      async ({ value }, ctx) => {
        if (value !== "waiting") return;
        const problem = await waitUntil(
          () => isQuiet(ctx),
          () => problemOf(runtime.value, ctx),
          () => sleep(EVERY, ctx),
        );
        // An owner can have been told that it cannot, in the bar.
        if (status.value.kind === "waiting") finish(problem);
      },
    );

    return {
      status: own.derive([status], ([now]) => now),
      ask: async ({ why }) => {
        ask(why);
        return null;
      },
      now: async (ctx) => {
        finish(await problemOf(runtime.value, ctx));
        return null;
      },
    };
  });
  host.serve(
    RestartBar,
    (_params, _principal, _admitted, own) => {
      const restart = own.get(Restart, {});
      return { status: restart.status, now: (ctx) => restart.now(ctx) };
    },
    { admit: admitOwner },
  );
  // Without this it only runs while something uses it.
  contribute(host, restartPlugin.id("keeper"), (own) => {
    own.get(Restart, {});
  });
});

/** Something has to start Pi Roam again: its own supervisor, or systemd. */
const statusFor = (why: string | null, { supervised }: ServerRuntime): Status =>
  supervised || process.env.SYSTEMD_EXEC_PID === `${process.pid}`
    ? { kind: "waiting", why, working: 0 }
    : { kind: "refused", why: "nothing starts it again after a stop" };

async function listen(signalled: () => void, ctx: ServerCtx): Promise<void> {
  process.on("SIGUSR2", signalled);
  await untilAborted(ctx);
  process.off("SIGUSR2", signalled);
}

/** Terminals are not counted, those go on by themselves. */
async function countWorking(runtime: ServerRuntime, ctx: ServerCtx): Promise<number> {
  const rows = Object.keys((await runtime.runner(ctx))?.state() ?? {}) as SessionId[];
  const facts = await (await ctx.get(Things, {})).factsOf({ rows }, ctx);
  return facts.filter(({ attention }) => attention === "working").length;
}

/** Why Pi Roam would not start again. */
async function problemOf(runtime: ServerRuntime, ctx: ServerCtx): Promise<string | undefined> {
  // A signal can come before Pi Roam saw what changed in its files.
  await runtime.config.reconcile(ctx);
  const check = await runtime.startCheck(ctx);
  return check.kind === "ready" ? undefined : check.problems.join(", ");
}

function stop(runtime: ServerRuntime): void {
  if (runtime.supervised) runtime.restart();
  else runtime.stop();
}
