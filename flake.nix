{
  description = "Packages from: 'https://github.com/earendil-works'

    Packages:

    - Pi
    - Pi-roam
    - Pi-Durable
    - Chord";

  outputs =
    _:
    let
      all = import ./. { system = "x86_64-linux"; };
    in
    {
      packages.x86_64-linux = all.packages;
      checks.x86_64-linux = all.checks;
    };
}
