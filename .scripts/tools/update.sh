# Updates pi, nixpkgs and Node.js to the newest version, and makes the npm locks that go with it.
cd "$DEVENV_ROOT"

tack update
locks
