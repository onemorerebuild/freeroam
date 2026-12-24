# The arguments of importNpmLock for a directory, with the versions of the .json files here put in.
{ lib }:
let
  patches = map lib.importJSON (
    lib.fileset.toList (lib.fileset.fileFilter (file: file.hasExt "json") ./.)
  );

  # Without these npm refuses the new version, because pi asks for exactly the old one.
  overrides = lib.listToAttrs (
    map (patch: lib.nameValuePair "${patch.package}@${patch.from}" patch.to) patches
  );

  apply =
    path: entry: patch:
    if lib.hasSuffix "node_modules/${patch.package}" path && entry.version or "" == patch.from then
      entry
      // {
        inherit (patch) integrity;
        version = patch.to;
        resolved = "https://registry.npmjs.org/${patch.package}/-/${baseNameOf patch.package}-${patch.to}.tgz";
      }
    else
      entry;
in
npmRoot:
let
  package = lib.importJSON (npmRoot + "/package.json");
  lock = lib.importJSON (npmRoot + "/package-lock.json");
in
{
  inherit npmRoot;
  package = package // {
    overrides = package.overrides or { } // overrides;
  };
  packageLock = lock // {
    packages = lib.mapAttrs (path: entry: lib.foldl' (apply path) entry patches) lock.packages;
  };
}
