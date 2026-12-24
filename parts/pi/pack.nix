# A built package as npm would publish it.
{
  runCommand,
  nodejs,
  source,
  name,
  place,
  build,
  extra ? "",
}:
runCommand "${name}-${build.version}.tgz" { nativeBuildInputs = [ nodejs ]; } ''
  export HOME=$TMPDIR
  mkdir -p "$(dirname ${place})"
  cp -r ${
    builtins.path {
      path = source + "/${place}";
      name = "${name}-folder";
    }
  } ${place}
  chmod -R u+w ${place}
  cp -rT ${build} ${place}
  chmod -R u+w ${place}
  cd ${place}
  ${extra}
  mkdir "$out"
  mv "$(npm pack --ignore-scripts --silent)" "$out/${name}.tgz"
''
