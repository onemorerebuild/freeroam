# The one of nixpkgs, or that of nodejs.org while nixpkgs is older than Pi Roam needs.
{
  lib,
  stdenv,
  autoPatchelfHook,
  fetchurl,
  nodejs_26,
  minimum,
  pin,
}:
let
  inherit (pin) version;
  system =
    {
      x86_64-linux = "linux-x64";
      aarch64-linux = "linux-arm64";
    }
    .${stdenv.hostPlatform.system};

  official = stdenv.mkDerivation {
    pname = "nodejs-official";
    inherit version;
    src = fetchurl {
      url = "https://nodejs.org/dist/v${version}/node-v${version}-${system}.tar.xz";
      sha256 = pin.sha256.${system};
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
      platforms = [
        "aarch64-linux"
        "x86_64-linux"
      ];
      sourceProvenance = [ lib.sourceTypes.binaryNativeCode ];
    };
  };
in
if lib.versionAtLeast nodejs_26.version minimum then nodejs_26 else official
