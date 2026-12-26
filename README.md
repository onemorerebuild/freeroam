# freeroam

[pi](https://pi.dev) and what comes with it, built from source and tested. There are no settings in the packages. Only what is in [patches](patches/README.md) is different from pi itself: newer versions of npm packages with a security problem.

| Package | What |
| --- | --- |
| `pi` | A coding agent for the terminal |
| `pi-roam` | Pi Roam, a shared space where people and agents work together |
| `pi-durable` | The library Pi Roam runs its agents on, in `lib/pi-durable/node_modules` |
| `chord` | The library Pi Roam itself is built on, in `lib/chord/node_modules` |

All four are built from the same commit, and have the same version. Pi Roam already contains Pi Durable and Chord, so you only need those two to build something of your own.

Two plugins for Pi Roam are our own. [`pi-roam-nixos`](plugins/nixos/README.md) makes your projects and settings from a file. [`pi-roam-restart`](plugins/restart/README.md) restarts Pi Roam when no session is working.

## Use it

```sh
nix run github:onemorerebuild/freeroam/dev#pi-roam
```

Or as an input of your flake, with the packages in `packages.x86_64-linux`, the only system we build and test for:

```nix
inputs.freeroam.url = "github:onemorerebuild/freeroam/dev";
```

## Use a plugin

Pi Roam loads the plugins that `pi.json` names. In `/etc/pi/pi.json` nobody can switch them off:

```nix
environment.etc."pi/pi.json".text = builtins.toJSON {
  plugins.sources = [ inputs.freeroam.packages.x86_64-linux.pi-roam-nixos ];
};
```

## With your own nixpkgs

The packages bring the nixpkgs they were tested with. To build them with yours, use `follows` if you pin with [tack](https://github.com/manic-systems/tack):

```toml
[inputs.freeroam]
url = "github:onemorerebuild/freeroam/dev"
follows = { nixpkgs = "nixpkgs" }
```

In any other flake, add `overlays.default` to your nixpkgs and take `pkgs.pi`. A `follows` in `flake.nix` does nothing: the pins are in `.tack`, not in `inputs`.

## With another git

Pi Roam has a small git for its agents, without `git send-email` and `git grep -P`. A git that is already on your `PATH` is used first. To build in another one:

```nix
pi-roam.override { git = pkgs.git; }
```

## Update

In the devenv, `update` moves pi, nixpkgs and Node.js to the newest version.
