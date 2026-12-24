// Writes the locks of the packages upstream has none for: locks.mjs <source> <directory>
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const wanted = ["pi-durable", "pi-roam"];
const [source, target] = process.argv.slice(2);
const read = (...path) => JSON.parse(readFileSync(join(source, ...path), "utf8"));

const { releaseLock } = await import(join(source, "apps/roam/scripts/release-lock.ts"));
const lock = read("package-lock.json");
const links = Object.values(lock.packages)
  .filter((entry) => entry.link)
  .map((entry) => [read(entry.resolved, "package.json").name, entry.resolved]);
const workspaces = new Map(
  links.map(([name]) => [name, { spec: `file:${name.split("/").at(-1)}.tgz`, integrity: "" }]),
);

rmSync(target, { recursive: true, force: true });
for (const name of wanted) {
  const made = releaseLock(lock, new Map(links).get(`@earendil-works/${name}`), workspaces);
  const packages = Object.fromEntries(
    Object.entries(made.packages).map(([at, { integrity, ...entry }]) => [
      at,
      integrity ? { ...entry, integrity } : entry,
    ]),
  );
  const root = {
    name: `${name}-install`,
    private: true,
    dependencies: packages[""].dependencies,
  };
  const write = (file, value) =>
    writeFileSync(join(target, name, file), `${JSON.stringify(value, null, 2)}\n`);
  mkdirSync(join(target, name), { recursive: true });
  write("package.json", root);
  write("package-lock.json", { ...made, name: root.name, packages: { ...packages, "": root } });
}
