{ pkgs, ... }:
{
  packages = [ pkgs.tack ];

  # Generated: by tack, and by update.sh of a part.
  git-hooks = {
    excludes = [
      "/\\.tack/"
      "/locks/"
    ];
    hooks.statix.settings.ignore = [ "**/.tack/**" ];
  };
}
