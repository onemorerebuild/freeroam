# Every npm package the source is built with.
{
  lib,
  stdenv,
  importNpmLock,
  nodejs,
  runCommand,
  source,
}:
let
  lock = lib.importJSON (source + "/package-lock.json");
  places = lib.unique (
    map (entry: entry.resolved) (lib.filter (entry: entry.link or false) (lib.attrValues lock.packages))
  );
  file = path: builtins.path { path = source + "/${path}"; };
  manifests = runCommand "pi-manifests" { } (
    lib.concatMapStrings (path: "install -D -m 644 ${file path} $out/${path}\n") (
      [
        "package.json"
        "package-lock.json"
      ]
      ++ map (place: "${place}/package.json") places
    )
  );
in
stdenv.mkDerivation {
  pname = "pi-node-modules";
  inherit (lock) version;
  src = manifests;

  npmDeps = importNpmLock {
    npmRoot = manifests;
    package = lib.importJSON (source + "/package.json");
    packageLock = lock;
  };
  npmRebuildFlags = [ "--ignore-scripts" ];
  nativeBuildInputs = [
    nodejs
    importNpmLock.npmConfigHook
  ];

  dontBuild = true;
  dontFixup = true;
  installPhase = ''
    mkdir -p "$out"
    find . -name node_modules -prune -print | while read -r dir; do
      mkdir -p "$out/$(dirname "$dir")"
      mv "$dir" "$out/$dir"
    done
  '';
}
