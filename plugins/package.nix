# A plugin of Pi Roam is its source, there is nothing to build.
{
  lib,
  runCommand,
  plugin,
}:
let
  inherit (lib.importJSON (plugin + "/plugin.json")) name version;
  source = lib.fileset.toSource {
    root = plugin;
    fileset = lib.fileset.difference (lib.fileset.fileFilter (
      file:
      lib.any file.hasExt [
        "css"
        "json"
        "ts"
        "tsx"
      ]
    ) plugin) (plugin + "/test");
  };
in
runCommand "pi-roam-${name}-${version}" { } "cp -r --no-preserve=mode ${source} $out"
