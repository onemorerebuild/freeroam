# Updates pi, nixpkgs and Node.js to the newest version, and makes the npm locks that go with it.
cd "$DEVENV_ROOT"

tack update
source=$(nix eval --impure --raw --expr '(import ./.tack).source')
node=$(nix build --impure --no-link --print-out-paths --expr '(import ./. { }).packages.pi.nodejs')
"$node/bin/node" --disable-warning=ExperimentalWarning shared/locks.mjs "$source" .
