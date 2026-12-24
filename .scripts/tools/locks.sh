# Makes the npm locks again, for the commit of pi in .tack.
cd "$DEVENV_ROOT"

new=$(nix build --impure --no-link --print-out-paths --expr '(import ./. { }).checks.locks.new')
cp --recursive --no-preserve=mode "$new/." .
