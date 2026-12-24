# freeroam

Packages of others, built from source and tested. They are stock: no patches and no settings.

| Package | What |
| --- | --- |
| `pi` | [pi](https://pi.dev), a coding agent for the terminal |
| `pi-roam` | Pi Roam, a shared space where people and agents work together |
| `pi-durable` | The library Pi Roam runs its agents on, in `lib/pi-durable/node_modules` |

```sh
nix run github:onemorerebuild/freeroam/dev#pi-roam
```

Every part in `parts/` pins its source and its own nixpkgs with [tack](https://github.com/manic-systems/tack). `parts/pi/update.sh` moves pi to its newest commit.
