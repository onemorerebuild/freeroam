{
  description = "Packages from: 'https://github.com/earendil-works'

    Packages:

    - Pi
    - Pi-roam
    - Pi-Durable
    - Chord";

  outputs =
    args:
    let
      pins = (import ./.tack) { overrides = args.tackOverrides or { }; };
      all = import ./. {
        inherit pins;
        system = "x86_64-linux";
      };
    in
    {
      packages.x86_64-linux = all.packages;
      checks.x86_64-linux = all.checks;

      # Builds the packages with your own nixpkgs, see the README.
      overlays.default = final: _: (import ./. { pkgs = final; }).packages;
    };
}
