# Builds the whole pi repository. The result is one .tgz per package, as npm would download it.
{
  lib,
  stdenv,
  fetchurl,
  importNpmLock,
  nodejs,
  patched,
  pi-env,
  source,
  version,
}:
let
  # The AI models that pi knows. The revision of this list is also its hash.
  catalog = lib.importJSON (source + "/nix/model-catalog.json");
  modelCatalog = fetchurl {
    name = "pi-model-catalog.json";
    url = "https://pi.dev/api/models/revisions/${catalog.revision}?types=chat,image,classifier";
    sha256 = lib.removePrefix "sha256-" catalog.revision;
  };

  inherit (stdenv.hostPlatform.node) platform arch;
in
stdenv.mkDerivation {
  pname = "pi-packages";
  inherit version;
  src = source;

  npmDeps = importNpmLock (patched source);
  npmRebuildFlags = [ "--ignore-scripts" ];
  nativeBuildInputs = [
    nodejs
    importNpmLock.npmConfigHook
  ];

  buildPhase = ''
    runHook preBuild
    node packages/ai/scripts/hydrate-model-catalog.ts ${modelCatalog}
    npm run build:offline
    npm run build --workspace apps/roam
    install -D ${lib.getExe pi-env} packages/env/bin/pi-env-${platform}-${arch}/pi-env
    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall
    mkdir "$out"
    npm pack --workspaces --ignore-scripts --silent --pack-destination "$out"
    runHook postInstall
  '';
  dontFixup = true;
}
