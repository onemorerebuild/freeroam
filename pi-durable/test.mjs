import { BACKGROUND_CONTEXT as context } from "@earendil-works/chord/context";
import { createModels } from "@earendil-works/pi-ai/models";
import { createRegistry, Harness } from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";

const harness = await Harness.open(
  await openNodeSqliteStorage("./state.sqlite"),
  { models: createModels(), registry: createRegistry() },
  context,
);
const root = await harness.root(context, { agent: { cwd: "/" } });
console.log(`conversation ${root.id}`);
await harness.close(context);
