{
  lib,
  bash,
  git,
  install,
  nodejs,
  openssh,
  ripgrep,
  version,
  release,
  lock,
}:
install {
  pname = "pi-roam";
  inherit version lock;
  description = "Shared space where people and agents work together";
  mainProgram = "pi-roam";
  # Last on PATH, so that agents find the versions of the machine first.
  postInstall = ''
    makeWrapper ${lib.getExe nodejs} "$out/bin/pi-roam" \
      --add-flags "$out/lib/pi-roam/node_modules/@earendil-works/pi-roam/dist/pi-roam.js" \
      --suffix PATH : ${
        lib.makeBinPath [
          bash
          git
          nodejs
          openssh
          ripgrep
        ]
      }
  '';
  installCheckPhase = ''
    runHook preInstallCheck
    test "$(HOME=$TMPDIR "$out/bin/pi-roam" --version)" = "${release}"
    runHook postInstallCheck
  '';
}
