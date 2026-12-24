{ config, pkgs, ... }:
let
  inherit (pkgs.stdenv.hostPlatform) system;
in
{
  tasks = {
    "build:pi" = {
      cwd = config.devenv.root;
      exec = ''
        mkdir -p "$DEVENV_STATE/build"
        for name in pi pi-roam pi-durable; do
          nix build ".#$name" --out-link "$DEVENV_STATE/build/$name" --print-build-logs
        done
      '';
      after = [ "check:done" ];
      before = [ "build:done" ];
    };

    "test:pi" = {
      cwd = config.devenv.root;
      exec = ''
        nix build .#checks.${system}.{pi-locks,pi-durable,pi-roam} --no-link --print-build-logs
      '';
      after = [ "build:done" ];
      before = [ "test:done" ];
    };
  };
}
