# Runs in devenv. In a Nix build the files belong to nobody, and then Pi Roam does not start.
{
  lib,
  writeShellApplication,
  chromium,
  nodejs,
  pi-roam,
  typescript,
}:
writeShellApplication {
  name = "test-plugins";
  runtimeInputs = [
    nodejs
    pi-roam
    typescript
  ];
  text = ''
    ln -sfn ${pi-roam}/lib/pi-roam/node_modules node_modules
    tsc --noEmit
    for plugin in */plugin.json; do
      pi-roam plugin check "$(dirname "$plugin")"
    done
    HOME=$(mktemp -d)
    export HOME
    export CHROMIUM_BIN=${lib.getExe chromium}
    node --disable-warning=ExperimentalWarning --import @earendil-works/pi-roam/v1/testing/register \
      --test --test-timeout=120000 --test-force-exit "*/test/*.test.ts"
  '';
}
