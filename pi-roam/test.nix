# In a VM: in a Nix build the files of Pi Roam belong to nobody, and then it does not start.
{
  testers,
  pi-roam,
  release,
}:
testers.runNixOSTest {
  name = "pi-roam";
  nodes.machine = {
    # Pi Roam uses up to 1.7 GB for a moment, when it builds its plugins at the start.
    virtualisation.memorySize = 4096;
    environment.systemPackages = [ pi-roam ];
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
}
