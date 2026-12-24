# Static, because Pi Roam copies it to the machines it reaches over SSH.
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
  pname = "pi-env-daemon";
  inherit version;
  src = builtins.path {
    name = "pi-env-daemon-source";
    path = source + "/${place}/daemon";
  };
  cargoLock.lockFile = builtins.path { path = source + "/${place}/daemon/Cargo.lock"; };

  preBuild = ''
    echo '{ "version": "${version}" }' > ../package.json
    # nixpkgs asks for the one of the system, upstream links its own.
    export AWS_LC_SYS_USE_SYSTEM=0
  '';

  doCheck = false;

  meta = {
    description = "Remote execution environment daemon for Pi Durable and Pi Roam";
    homepage = "https://pi.dev";
    license = lib.licenses.mit;
    mainProgram = "pi-env";
    platforms = lib.platforms.linux;
  };
}
