{
  lib,
  stdenv,
  autoPatchelfHook,
  fd,
  install,
  libxcb,
  nodejs,
  ripgrep,
  wl-clipboard,
  xclip,
  version,
  release,
  lock,
}:
install {
  pname = "pi";
  inherit version lock;
  description = "Coding agent for the terminal";
  mainProgram = "pi";
  nativeBuildInputs = [ autoPatchelfHook ];
  buildInputs = [
    stdenv.cc.cc.lib
    libxcb
  ];
  postInstall = ''
    makeWrapper ${lib.getExe nodejs} "$out/bin/pi" \
      --add-flags "$out/lib/pi/node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js" \
      --suffix PATH : ${lib.makeBinPath [ nodejs ]} \
      --prefix PATH : ${
        lib.makeBinPath [
          fd
          ripgrep
          wl-clipboard
          xclip
        ]
      }
  '';
  installCheckPhase = ''
    runHook preInstallCheck
    test "$(HOME=$TMPDIR "$out/bin/pi" --version)" = "${release}"
    node -e "require('$out/lib/pi/node_modules/@silvia-odwyer/photon-node')"
    runHook postInstallCheck
  '';
}
