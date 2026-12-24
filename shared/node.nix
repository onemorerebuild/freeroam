# Node.js from nixpkgs, or from nodejs.org while the one in nixpkgs is too old for Pi Roam.
{
  lib,
  stdenv,
  autoPatchelfHook,
  fetchurl,
  nodejs_26,
  source,
}:
let
  minimum = lib.removePrefix ">=" (lib.importJSON (source + "/apps/roam/package.json")).engines.node;

  official = stdenv.mkDerivation rec {
    pname = "nodejs-official";
    version = "26.15.1";
    src = fetchurl {
      url = "https://nodejs.org/dist/v${version}/node-v${version}-linux-x64.tar.xz";
      sha256 = "382e7f8a496c242fcfa2063d23d7904cb5b0629a6cb059e26548f047511e41ae";
    };
    nativeBuildInputs = [ autoPatchelfHook ];
    buildInputs = [ stdenv.cc.cc.lib ];
    dontConfigure = true;
    dontBuild = true;
    dontStrip = true;
    installPhase = ''
      runHook preInstall
      mkdir -p $out
      cp -r bin include lib share $out/
      export PATH=$out/bin:$PATH
      patchShebangs --build $out/bin $out/lib/node_modules
      runHook postInstall
    '';
    doInstallCheck = true;
    installCheckPhase = ''
      test "$($out/bin/node --version)" = "v${version}"
    '';
    meta = {
      description = "Node.js from nodejs.org";
      homepage = "https://nodejs.org";
      license = lib.licenses.mit;
      mainProgram = "node";
      platforms = [ "x86_64-linux" ];
      sourceProvenance = [ lib.sourceTypes.binaryNativeCode ];
    };
  };
in
if lib.versionAtLeast nodejs_26.version minimum then nodejs_26 else official
