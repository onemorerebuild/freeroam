{
  lib,
  runCommand,
  nodejs,
  source,
}:
let
  ours = lib.fileset.toSource {
    root = ../.;
    fileset = lib.fileset.unions [
      ../chord/lock
      ../pi-durable/lock
      ../pi-roam/lock
    ];
  };
in
runCommand "locks" { nativeBuildInputs = [ nodejs ]; } ''
  node --disable-warning=ExperimentalWarning ${./locks.mjs} ${source} made
  diff -r made ${ours} || {
    echo "The lock directories do not belong to the commit of pi in .tack. Run: update" >&2
    exit 1
  }
  touch $out
''
