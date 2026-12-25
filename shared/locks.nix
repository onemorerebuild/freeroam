{
  lib,
  runCommand,
  writeText,
  nodejs,
  patched,
  source,
}:
let
  lock = writeText "package-lock.json" (builtins.toJSON (patched source).packageLock);

  new = runCommand "new-locks" { nativeBuildInputs = [ nodejs ]; } ''
    node --disable-warning=ExperimentalWarning ${./locks.mjs} ${source} ${lock} $out
  '';

  ours = lib.fileset.toSource {
    root = ../.;
    fileset = lib.fileset.unions [
      ../chord/lock
      ../pi-durable/lock
      ../pi-roam/lock
    ];
  };
in
runCommand "locks" { passthru = { inherit new; }; } ''
  diff -r ${new} ${ours} || {
    echo "The lock directories are out of date. Run: locks" >&2
    exit 1
  }
  touch $out
''
