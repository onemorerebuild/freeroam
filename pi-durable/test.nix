# Opens the same database twice. The second run has to find the conversation of the first.
{
  runCommand,
  nodejs,
  pi-durable,
}:
runCommand "pi-durable-storage" { nativeBuildInputs = [ nodejs ]; } ''
  ln -s ${pi-durable}/lib/pi-durable/node_modules node_modules
  cp ${./test.mjs} test.mjs
  node test.mjs >first
  node test.mjs >second
  cat first
  cmp first second
  touch $out
''
