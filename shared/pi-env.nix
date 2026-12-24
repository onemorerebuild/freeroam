# pi-env runs the commands of agents. It is static, because Pi Roam copies it to other machines.
{
  lib,
  pkgsStatic,
  source,
}:
let
  place = "packages/env";
  inherit (lib.importJSON (source + "/${place}/package.json")) version;
in
pkgsStatic.rustPlatform.buildRustPackage {
  pname = "pi-env";
  inherit version;
  src = builtins.path {
    name = "pi-env-source";
    path = source + "/${place}/daemon";
  };
  cargoLock.lockFile = builtins.path { path = source + "/${place}/daemon/Cargo.lock"; };

  # nixpkgs turns AWS_LC_SYS_USE_SYSTEM on, but pi builds its own copy of AWS-LC.
  preBuild = ''
    echo '{ "version": "${version}" }' > ../package.json
    export AWS_LC_SYS_USE_SYSTEM=0
  '';

  doCheck = false;

  meta = {
    description = "Runs commands and terminals for Pi Durable and Pi Roam";
    homepage = "https://pi.dev";
    license = lib.licenses.mit;
    mainProgram = "pi-env";
    platforms = [ "x86_64-linux" ];
  };
}
