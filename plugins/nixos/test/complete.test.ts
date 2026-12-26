// Fails when Roam has something that the file or the README does not know yet.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ThingKinds } from "@earendil-works/pi-roam/v1/server";
import { File, Project } from "../file.ts";
import { HANDLERS } from "../settings/index.ts";
import { TOOL_WORDS } from "../settings/tools.ts";
import { TestRoam } from "./roam.ts";

const ELSEWHERE: Readonly<Record<string, string>> = {
  "pi.mcp.server": "mcp.json",
  "pi.mcp.files": "pi.json",
  "pi.backup.backup": "pi.json",
  "pi.radius.account": "pi.json",
  "pi.radius.machine": "comes with a Radius account",
  "pi.radius.models": "comes with a Radius account",
  "pi.environments.this-device": "is always there",
  "pi.sessions.agent": "comes with every session",
  "pi.secrets.file": "Roam makes its own vault",
  "pi.secrets.settings": "Roam makes its own vault",
};

it("handles every kind of thing", async () => {
  const roam = await TestRoam.start();
  try {
    const kinds: string[] = [
      ...(await roam.server.host.registry(ThingKinds, context)).value.keys(),
      // Every AI provider is a kind of its own, all of them in models.json.
    ].filter((kind) => !kind.startsWith("pi.providers."));
    const known = new Set([
      ...HANDLERS.map(({ kind }) => kind as string),
      ...Object.keys(ELSEWHERE),
    ]);
    assert.ok(kinds.length > 30);
    assert.deepEqual([...known].sort(), kinds.sort());
  } finally {
    await roam.close();
  }
});

it("explains every word in the README", () => {
  const readme = readFileSync(join(import.meta.dirname, "..", "README.md"), "utf8");
  const words = [File, Project].flatMap((schema) =>
    Object.keys((schema as unknown as { properties: object }).properties),
  );
  const missing = [...words, ...TOOL_WORDS].filter((word) => !readme.includes(`\`${word}\``));
  assert.deepEqual(missing, []);
});
