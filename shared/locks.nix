{
  lib,
  runCommand,
  nodejs,
  source,
}:
let
  new = runCommand "new-locks" { nativeBuildInputs = [ nodejs ]; } ''
    node --disable-warning=ExperimentalWarning ${./locks.mjs} ${source} $out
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
