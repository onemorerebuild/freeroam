{
  system ? builtins.currentSystem,
  pins ? import ./.tack,
  pkgs ? import pins.nixpkgs { inherit system; },
}:
let
  inherit (pins) source;
  inherit (pkgs) lib;

  # 1.11.0-unstable-abee096: the last release of pi, and the later commit that we build.
  release = (lib.importJSON (source + "/apps/roam/package.json")).version;
  version = "${release}-unstable-${lib.substring 0 7 pins._meta.source.rev}";

  callPackage = pkgs.newScope (shared // packages);

  shared = {
    inherit source release version;
    nodejs = callPackage ./shared/node.nix { inherit pins; };
    patched = callPackage ./patches { };
    pi-env = callPackage ./shared/pi-env.nix { };
    tarballs = callPackage ./shared/build.nix { };
    install = callPackage ./shared/install.nix;
  };

  packages = {
    pi = callPackage ./pi/package.nix { };
    pi-roam = callPackage ./pi-roam/package.nix { git = pkgs.gitMinimal; };
    pi-durable = callPackage ./pi-durable/package.nix { };
    chord = callPackage ./chord/package.nix { };
    # Not `nixos`: nixpkgs has a function with that name, and the overlay would replace it.
    pi-roam-nixos = callPackage ./plugins/package.nix { plugin = ./plugins/nixos; };
    pi-roam-restart = callPackage ./plugins/package.nix { plugin = ./plugins/restart; };
  };
in
{
  inherit packages;

  checks = {
    locks = callPackage ./shared/locks.nix { };
    patches = callPackage ./patches/test.nix { };
    pi-roam = callPackage ./pi-roam/test.nix { };
    pi-durable = callPackage ./pi-durable/test.nix { };
    plugins = callPackage ./plugins/e2e.nix { };
  };

  tests.plugins = callPackage ./plugins/test.nix { };
}
