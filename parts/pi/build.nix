# One package of the source, built on its own, so that a new commit rebuilds only what it changed.
{
  lib,
  stdenv,
  fetchurl,
  nodejs,
  source,
  modules,
  name,
  place,
  # The packages of the source it depends on: { <name> = { place, build }; }
  dependencies,
}:
let
  manifest = lib.importJSON (source + "/${place}/package.json");

  ignored = [
    "test"
    "test-workers"
    "bench"
    "docs"
    "examples"
    "daemon"
    "CHANGELOG.md"
    "README.md"
  ];
  root = "${source}/${place}";
  src = builtins.path {
    name = "${name}-source";
    path = source + "/${place}";
    filter = path: _: !(lib.elem (lib.removePrefix "${root}/" path) ignored);
  };

  scripts = lib.unique (
    map lib.head (
      lib.filter lib.isList (
        builtins.split "\\.\\./\\.\\./(scripts/[A-Za-z0-9._-]+)" (
          lib.concatStringsSep " " (lib.attrValues manifest.scripts)
        )
      )
    )
  );
  shared = [
    "package.json"
    "tsconfig.base.json"
  ]
  ++ scripts;
  file = path: builtins.path { path = source + "/${path}"; };

  catalogPin = lib.importJSON (source + "/nix/model-catalog.json");
  modelCatalog = fetchurl {
    name = "pi-model-catalog.json";
    url = "https://pi.dev/api/models/revisions/${catalogPin.revision}?types=chat,image,classifier";
    sha256 = lib.removePrefix "sha256-" catalogPin.revision;
  };
  offline = manifest.scripts ? "build:offline";
in
stdenv.mkDerivation {
  pname = "${name}-build";
  inherit (manifest) version;
  dontUnpack = true;
  nativeBuildInputs = [ nodejs ];

  configurePhase = ''
    runHook preConfigure

    ${lib.concatMapStrings (path: "install -D -m 644 ${file path} ${path}\n") shared}
    mkdir -p "$(dirname ${place})"
    cp -r ${src} ${place}
    chmod -R u+w ${place}

    mkdir -p node_modules/@earendil-works
    ln -s ${modules}/node_modules/{.bin,*} node_modules/ 2>/dev/null || true
    ln -s ${modules}/node_modules/@earendil-works/* node_modules/@earendil-works/
    link() {
      rm -rf "node_modules/@earendil-works/$1"
      ln -s "../../$2" "node_modules/@earendil-works/$1"
      if [ -d "${modules}/$2/node_modules" ]; then cp -r "${modules}/$2/node_modules" "$2/node_modules"; chmod -R u+w "$2/node_modules"; fi
    }
    link ${name} ${place}
    ${lib.concatStrings (
      lib.mapAttrsToList (dependency: it: ''
        mkdir -p "$(dirname ${it.place})"
        cp -r ${it.build} ${it.place}
        chmod -R u+w ${it.place}
        link ${dependency} ${it.place}
      '') dependencies
    )}

    runHook postConfigure
  '';

  buildPhase = ''
    runHook preBuild
    cd ${place}
    ${lib.optionalString offline "node scripts/hydrate-model-catalog.ts ${modelCatalog}"}
    npm run ${if offline then "build:offline" else "build"}
    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall
    rm -rf node_modules
    cp -r . "$out"
    runHook postInstall
  '';
  dontFixup = true;

  passthru = { inherit manifest; };
}
