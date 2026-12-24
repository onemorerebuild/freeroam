# Installs a package from its lock, with the packages built here instead of those of npm.
{
  lib,
  stdenv,
  importNpmLock,
  makeWrapper,
  nodejs,
  tarballs,
  pname,
  version,
  lock,
  description,
  mainProgram ? null,
  buildInputs ? [ ],
  nativeBuildInputs ? [ ],
  postInstall ? "",
  installCheckPhase ? null,
}:
let
  inLock = lib.importJSON (lock + "/package-lock.json");
in
stdenv.mkDerivation {
  inherit pname version;
  src = lib.cleanSource lock;

  npmDeps = importNpmLock {
    npmRoot = lock;
    packageSourceOverrides = lib.filterAttrs (place: _: inLock.packages ? ${place}) (
      lib.mapAttrs' (
        name: tarball: lib.nameValuePair "node_modules/@earendil-works/${name}" "${tarball}/${name}.tgz"
      ) tarballs
    );
  };
  npmFlags = [ "--legacy-peer-deps" ];
  npmRebuildFlags = [ "--ignore-scripts" ];

  nativeBuildInputs = [
    nodejs
    importNpmLock.npmConfigHook
    makeWrapper
  ]
  ++ nativeBuildInputs;
  buildInputs = [ nodejs ] ++ buildInputs;

  dontBuild = true;
  dontStrip = true;

  installPhase = ''
    runHook preInstall
    mkdir -p "$out/lib/${pname}"
    cp -R package.json node_modules "$out/lib/${pname}/"
    runHook postInstall
  '';
  inherit postInstall;

  doInstallCheck = installCheckPhase != null;
  inherit installCheckPhase;

  passthru = { inherit nodejs; };

  meta = {
    inherit description;
    homepage = "https://pi.dev";
    license = lib.licenses.mit;
    platforms = [
      "aarch64-linux"
      "x86_64-linux"
    ];
    sourceProvenance = with lib.sourceTypes; [
      fromSource
      binaryNativeCode
    ];
  }
  // lib.optionalAttrs (mainProgram != null) { inherit mainProgram; };
}
