# Makes the npm locks again, after a change in .tack or in patches.
cd "$DEVENV_ROOT"

new=$(nix build --impure --no-link --print-out-paths --expr '(import ./. { }).checks.locks.new')
cp --recursive --no-preserve=mode "$new/." .
