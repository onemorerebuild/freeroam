# Every part pins its own nixpkgs, so that an update of one leaves the others alone.
system: {
  pi = import ./pi { inherit system; };
}
