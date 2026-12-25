{
  lib,
  bash,
  git,
  install,
  nodejs,
  openssh,
  ripgrep,
  release,
}:
install {
  pname = "pi-roam";
  lock = ./lock;
  description = "Shared space where people and agents work together";
  mainProgram = "pi-roam";
  # --suffix puts these last: a git or node that is already on your PATH is used first.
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
