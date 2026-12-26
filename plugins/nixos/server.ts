// Follows the file, and makes Roam the way it says at every start and every change.
import { homedir } from "node:os";
import { isDeepStrictEqual } from "node:util";
import {
  contribute,
  defineFacet,
  PI_WORKSPACE,
  ThingsList,
  until,
  withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import {
  type ConfigEntryReport,
  ConfigFiles,
  configFile,
  Things,
} from "@earendil-works/pi-roam/v1/server";
import { KINDS } from "./access.ts";
import { FOLLOWER, NixosFile } from "./file.ts";
import { MemoryDocument } from "./memory.ts";
import { pass, type Result } from "./pass.ts";
import { describe } from "./path.ts";
import { planOf } from "./plan.ts";

const NOTHING: Result = { done: [], problems: [] };

export default defineFacet((host, self) => {
  self.contribute(ConfigFiles, [NixosFile]);
  contribute(host, FOLLOWER, (own) => {
    const file = configFile(own, NixosFile);
    const state = own.follow(file.attach);
    const memory = own.document(MemoryDocument);
    const { restoring } = own.get(Things, {});
    // What comes later has to go off in the projects that do not name it.
    const top = Object.values(KINDS).map(
      (kind) => own.get(ThingsList, { workspace: PI_WORKSPACE, kind, from: "here" }).list,
    );
    const situation = own.derive(
      [state, restoring, ...top],
      ([{ generation }, busy, ...lists]) => ({
        generation,
        busy,
        top: lists.flatMap(({ rows }) => rows.map(({ thing }) => thing)),
      }),
    );
    own.on(situation, async ({ value }, ctx) => {
      // Roam takes no changes during a restore. After it, this runs again.
      if (value.busy) return;
      const isCurrent = () =>
        isDeepStrictEqual(situation.value, value) && !ctx.abortSignal?.aborted;
      const { admin, pi } = state.value.layers;
      const layer = admin.kind === "absent" ? pi : admin;
      // Roam waits for an answer, also when the file is broken.
      const result =
        layer.kind === "read"
          ? await pass(planOf(layer.value, homedir()), memory, isCurrent, ctx)
          : NOTHING;
      if (result === undefined) return;
      // A name can be new in `mcp.json`, that Roam reads a moment later. Then this runs again.
      if (result.problems.length > 0) {
        const soon = withAbortSignal(AbortSignal.timeout(1000), ctx);
        await until(situation, () => !isCurrent(), soon).catch(() => {});
        if (!isCurrent()) return;
      }
      const { generation } = value;
      file.report({ generation, reporter: FOLLOWER, entries: entriesOf(result) });
    });
  });
});

/** Roam does not show all of `at`, so the text says it too. */
const entriesOf = ({ done, problems }: Result): ConfigEntryReport[] => [
  ...done.map((path) => ({
    at: path || "/",
    status: "applied" as const,
    text: `${describe(path) || "the top"} is in Roam`,
  })),
  ...problems.map(({ path, text }) => ({
    at: path,
    status: "not-applied" as const,
    text: `${describe(path)}: ${text}`,
  })),
];
