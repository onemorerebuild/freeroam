# Tests our plugins in the Pi Roam that is built here.
cd "$DEVENV_ROOT/plugins"

test=$(nix build --impure --no-link --print-out-paths --expr '(import ./.. { }).tests.plugins')
"$test/bin/test-plugins"
