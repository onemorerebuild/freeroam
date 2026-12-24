{
  pkgs,
  source,
  nodejs,
  packages,
  release,
}:
{
  pi-locks = pkgs.runCommand "pi-locks" { nativeBuildInputs = [ nodejs ]; } ''
    node --disable-warning=ExperimentalWarning ${./locks.mjs} ${source} locks
    diff -r locks ${./locks} || {
      echo "run parts/pi/update.sh" >&2
      exit 1
    }
    touch $out
  '';

  # A conversation survives the process that made it.
  pi-durable = pkgs.runCommand "pi-durable-storage" { nativeBuildInputs = [ nodejs ]; } ''
    ln -s ${packages.pi-durable}/lib/pi-durable/node_modules node_modules
    cp ${./durable.mjs} durable.mjs
    node durable.mjs >first
    node durable.mjs >second
    cat first
    cmp first second
    touch $out
  '';

  # In a machine: Pi Roam wants a home that belongs to its user, and a build has none.
  pi-roam = pkgs.testers.runNixOSTest {
    name = "pi-roam";
    nodes.machine = {
      virtualisation.memorySize = 2048;
      environment.systemPackages = [ packages.pi-roam ];
      users.users.check.isNormalUser = true;
    };
    testScript = ''
      machine.wait_for_unit("multi-user.target")
      machine.succeed("su - check -c 'pi-roam start >/dev/null'")
      machine.succeed("su - check -c 'pi-roam status' | grep -F ${release}")
      machine.succeed("curl -sf http://127.0.0.1:8799/ | grep -F '<title>Pi Roam'")
      machine.succeed("su - check -c 'pi-roam stop'")
      machine.fail("curl -sf http://127.0.0.1:8799/")
    '';
  };
}
