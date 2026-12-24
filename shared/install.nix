# An npm install of one package: pi's own packages come from build.nix, the others from npm.
{
  lib,
  stdenv,
  importNpmLock,
  makeWrapper,
  nodejs,
  nukeReferences,
  source,
  tarballs,
  release,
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
  packagesIn = lockfile: (lib.importJSON lockfile).packages;

  # In the lock of the pi repository, its own packages are links.
  repoPackages = lib.filterAttrs (_: entry: entry.link or false) (
    packagesIn (source + "/package-lock.json")
  );
in
stdenv.mkDerivation {
  inherit pname version;
  src = lib.cleanSource lock;

  npmDeps = importNpmLock {
    npmRoot = lock;
    packageSourceOverrides = lib.mapAttrs (
      path: _: "${tarballs}/earendil-works-${baseNameOf path}-${release}.tgz"
    ) (lib.intersectAttrs repoPackages (packagesIn (lock + "/package-lock.json")));
  };
  # Stops when a package does not support our version of Node.js, see node.nix.
  npmInstallFlags = [ "--engine-strict" ];
  npmRebuildFlags = [ "--ignore-scripts" ];

  nativeBuildInputs = [
    nodejs
    importNpmLock.npmConfigHook
    makeWrapper
    nukeReferences
  ]
  ++ nativeBuildInputs;
  buildInputs = [ nodejs ] ++ buildInputs;

  dontBuild = true;
  dontStrip = true;

  # .package-lock.json names every .tgz. nuke-refs removes that, or Nix installs all of those as well.
  installPhase = ''
    runHook preInstall
    nuke-refs node_modules/.package-lock.json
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
    platforms = [ "x86_64-linux" ];
    sourceProvenance = with lib.sourceTypes; [
      fromSource
      binaryNativeCode
    ];
  }
  // lib.optionalAttrs (mainProgram != null) { inherit mainProgram; };
}
