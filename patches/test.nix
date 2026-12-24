# Fails when a patch can go, because pi has another version of the package now.
{
  runCommand,
  jq,
  source,
}:
runCommand "patches" { nativeBuildInputs = [ jq ]; } ''
  shopt -s nullglob
  for patch in ${./.}/*.json; do
    package=$(jq -r .package "$patch")
    from=$(jq -r .from "$patch")
    now=$(jq -r --arg end "node_modules/$package" \
      '[.packages | to_entries[] | select(.key | endswith($end)) | .value.version] | unique | join(" ")' \
      ${source}/package-lock.json)
    if [[ " $now " != *" $from "* ]]; then
      echo "patches/$(basename "$patch") can go: it replaces $package $from, and pi has ''${now:-none} now" >&2
      exit 1
    fi
  done
  touch $out
''
