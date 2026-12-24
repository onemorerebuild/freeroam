# pi, Pi Roam and Pi Durable, built from one commit of their source.
{ system }:
let
  pins = import ./.tack;
  inherit (pins) source;
  pkgs = import pins.nixpkgs { inherit system; };
  inherit (pkgs) lib callPackage;

  manifest = place: lib.importJSON "${source}/${place}/package.json";

  # The packages of the source: { <name> = <directory>; }
  places =
    lib.mapAttrs'
      (at: it: {
        name = lib.removePrefix "node_modules/@earendil-works/" at;
        value = it.resolved;
      })
      (
        lib.filterAttrs (
          at: it: (it.link or false) && lib.hasPrefix "node_modules/@earendil-works/" at
        ) (lib.importJSON "${source}/package-lock.json").packages
      );

  nodejs = callPackage ./node.nix {
    pin = lib.importJSON ./node.json;
    minimum = lib.removePrefix ">=" (manifest places.pi-roam).engines.node;
  };
  daemon = callPackage ./daemon.nix { inherit source; };
  modules = callPackage ./modules.nix { inherit source nodejs; };

  needs =
    name:
    let
      directly =
        name:
        let
          it = manifest places.${name};
        in
        lib.filter (other: places ? ${other}) (
          map (lib.removePrefix "@earendil-works/") (
            lib.attrNames (it.dependencies or { } // it.devDependencies or { } // it.peerDependencies or { })
          )
        );
    in
    map (it: it.key) (
      lib.tail (
        builtins.genericClosure {
          startSet = [ { key = name; } ];
          operator = it: map (key: { inherit key; }) (directly it.key);
        }
      )
    );

  builds = lib.mapAttrs (
    name: place:
    callPackage ./build.nix {
      inherit
        source
        nodejs
        modules
        name
        place
        ;
      dependencies = lib.genAttrs (needs name) (other: {
        place = places.${other};
        build = builds.${other};
      });
    }
  ) places;

  target =
    {
      x86_64-linux = "linux-x64";
      aarch64-linux = "linux-arm64";
    }
    .${system};
  tarballs = lib.mapAttrs (
    name: place:
    callPackage ./pack.nix {
      inherit
        source
        nodejs
        name
        place
        ;
      build = builds.${name};
      extra = lib.optionalString (
        name == "pi-env"
      ) "install -D ${lib.getExe daemon} bin/pi-env-${target}/pi-env";
    }
  ) places;

  install = args: callPackage ./install.nix ({ inherit nodejs tarballs; } // args);
  # Upstream's number is that of its last release, and this is a later commit.
  release = (manifest places.pi-roam).version;
  version = "${release}-unstable-${lib.substring 0 7 pins._meta.source.rev}";
in
rec {
  packages = {
    pi = callPackage ./pi.nix {
      inherit
        install
        nodejs
        version
        release
        ;
      lock = "${source}/packages/coding-agent/install-lock";
    };
    pi-roam = callPackage ./roam.nix {
      inherit
        install
        nodejs
        version
        release
        ;
      lock = ./locks/pi-roam;
    };
    pi-durable = install {
      pname = "pi-durable";
      inherit version;
      lock = ./locks/pi-durable;
      description = "Library that runs agents and keeps what they did";
    };
  };

  checks = import ./checks.nix {
    inherit
      pkgs
      source
      nodejs
      packages
      release
      ;
  };
}
