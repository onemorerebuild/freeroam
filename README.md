# freeroam

[pi](https://pi.dev) and what comes with it, built from source and tested. The packages are stock: no patches and no settings.

| Package | What |
| --- | --- |
| `pi` | A coding agent for the terminal |
| `pi-roam` | Pi Roam, a shared space where people and agents work together |
| `pi-durable` | The library Pi Roam runs its agents on, in `lib/pi-durable/node_modules` |

They are built from the same commit, and have the same version. Pi Roam already contains Pi Durable, so you only need that one to build something of your own.

## Use it

```sh
nix run github:onemorerebuild/freeroam/dev#pi-roam
```

Or as an input of your flake, with the packages in `packages.x86_64-linux`, the only system we build and test for:

```nix
inputs.freeroam.url = "github:onemorerebuild/freeroam/dev";
```

## Update

In the devenv, `update` moves pi and nixpkgs to their newest commit.
