// For other plugins: `(await ctx.get(Restart, {})).ask({ why: "a new theme" }, ctx)`.
import { method, obj } from "@earendil-works/pi-roam/v1";
import { Status, Why } from "./contract.ts";
import { restartPlugin } from "./plugin.ts";

export const Restart = restartPlugin.local("restart", {
  version: 1,
  params: {},
  members: {
    status: Status,
    /** Restarts as soon as no session is working. */
    ask: method(obj({ why: Why })),
    now: method(),
  },
});
