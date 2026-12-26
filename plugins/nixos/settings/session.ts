import { bool, obj, opt, type Static, str, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ThinkingLevel } from "@earendil-works/pi-roam/v1/harness";
import { type SessionDefaults, SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import type { Access } from "../access.ts";
import { type Roam, valueOf } from "../roam.ts";
import { type Handler, handlerOf, type Item, itemOf } from "./item.ts";

export const Session = obj({
  /** "<ai>/<model>" */
  model: opt(str({ pattern: "^[^/]+/.+$", max: 400 })),
  thinking: opt(ThinkingLevel),
  shared: opt(bool()),
});
export type Session = Static<typeof Session>;

/** Each on its own, so a change of one never writes back an old value of another. */
const field = (name: "model" | "shared" | "location"): Handler =>
  handlerOf(`session/${name}`, SessionDefaultsKind, {
    read: async (ref, ctx) => (await valueOf(ref.defaults!, ctx))[name],
    write: (ref, value, ctx) => ref.setFields!({ [name]: value }, ctx),
  });
const MODEL = field("model");
const SHARED = field("shared");
const LOCATION = field("location");

export const SESSION_HANDLERS: readonly Handler[] = [MODEL, SHARED, LOCATION];

async function defaultsOf(roam: Roam): Promise<SessionDefaults> {
  const thing = await roam.one(SessionDefaultsKind.name);
  const { defaults } = await roam.open(SessionDefaultsKind, { workspace: roam.pi, thing });
  return valueOf(defaults!, roam.ctx);
}

/** No model when its AI is off there: then the page asks. */
async function modelIn(
  project: WorkspaceId,
  access: Access,
  { model, thinking }: Session,
  isOwn: boolean,
) {
  if (model === undefined) {
    const { model: first } = await defaultsOf(access.roam);
    const on = first !== null && (await access.isOn(project, "ai", first.provider));
    return { value: on ? { ...first, thinking: thinking ?? first.thinking } : null };
  }
  const name = model.slice(0, model.indexOf("/"));
  const provider = await access.find("ai", name);
  if (provider !== undefined && (await access.isOn(project, "ai", provider))) {
    const id = model.slice(name.length + 1);
    return { value: { provider, model: id, thinking: thinking ?? "medium" } };
  }
  const problem = provider === undefined ? `there is no "${name}"` : `${name} is off here`;
  return { value: null, ...(isOwn ? { problem } : {}) };
}

export function sessionItems(
  project: string,
  own: Session = {},
  { session, folder, machine }: { session: Session; folder: string; machine: string },
): Item[] {
  const top = project === "";
  const model = itemOf(project, MODEL, (workspace, access) =>
    modelIn(workspace, access, session, own.model !== undefined),
  );
  const shared = itemOf(project, SHARED, async (_, { roam }) => ({
    value: session.shared ?? (await defaultsOf(roam)).shared,
  }));
  const location = itemOf(project, LOCATION, async (_, access) => ({
    value: {
      kind: "folder",
      location: { machine: await access.machine(machine), folder },
    },
  }));
  if (!top) return [model, shared, location];
  return [
    ...(own.model === undefined && own.thinking === undefined ? [] : [model]),
    ...(own.shared === undefined ? [] : [shared]),
  ];
}
