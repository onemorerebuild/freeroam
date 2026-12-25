# pi-env runs the commands of agents. It is static, because Pi Roam copies it to other machines.
{
  lib,
  pkgsStatic,
  source,
}:
let
  src = builtins.path {
    name = "pi-env-source";
    path = source + "/packages/env";
  };
in
pkgsStatic.rustPlatform.buildRustPackage {
  pname = "pi-env";
  inherit (lib.importJSON (src + "/package.json")) version;
  inherit src;
  sourceRoot = "pi-env-source/daemon";
  cargoLock.lockFile = src + "/daemon/Cargo.lock";

  # nixpkgs turns AWS_LC_SYS_USE_SYSTEM on, but pi builds its own copy of AWS-LC.
  preBuild = "export AWS_LC_SYS_USE_SYSTEM=0";

  meta = {
    description = "Runs commands and terminals for Pi Durable and Pi Roam";
    homepage = "https://pi.dev";
    license = lib.licenses.mit;
    mainProgram = "pi-env";
    platforms = [ "x86_64-linux" ];
  };
}
