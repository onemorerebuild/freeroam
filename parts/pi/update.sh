#!/usr/bin/env bash
# Moves pi to the newest commit, with the nixpkgs it is built with.
set -euo pipefail
cd "$(dirname "$0")"

tack update
source=$(nix eval --impure --raw --expr '(import ./.tack).source')
node=$(nix build --impure --no-link --print-out-paths --expr '(import ./. { system = builtins.currentSystem; }).packages.pi.nodejs')
"$node/bin/node" --disable-warning=ExperimentalWarning locks.mjs "$source" locks
