{
  description = "Packages of others, built and tested by us";

  outputs =
    _:
    let
      merge = builtins.foldl' (all: part: all // part) { };
      each =
        output:
        builtins.listToAttrs (
          map
            (system: {
              name = system;
              value = merge (map (part: part.${output}) (builtins.attrValues (import ./parts system)));
            })
            [
              "x86_64-linux"
              "aarch64-linux"
            ]
        );
    in
    {
      packages = each "packages";
      checks = each "checks";
    };
}
