{ install }:
install {
  pname = "chord";
  lock = ./lock;
  description = "Library for apps across processes, what Pi Roam is built on";
  installCheckPhase = ''
    runHook preInstallCheck
    cd "$out/lib/chord"
    node --input-type=module -e 'await import("@earendil-works/chord")'
    runHook postInstallCheck
  '';
}
