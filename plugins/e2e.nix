# As on a real machine: Pi Roam as a service, the files in /etc/pi, and a switch to a new configuration.
{
  lib,
  runCommand,
  testers,
  sqlite,
  pi-roam,
  pi-roam-nixos,
  pi-roam-restart,
}:
let
  loads =
    nixos:
    lib.toJSON {
      plugins.sources = [
        nixos
        pi-roam-restart
      ];
    };
  makes =
    projects:
    lib.toJSON {
      folder = "/home/roam/projects";
      inherit projects;
    };

  newer = runCommand "pi-roam-nixos-newer" { } ''
    cp -r --no-preserve=mode ${pi-roam-nixos} $out
    sed -i 's/"version": "[^"]*"/"version": "99.0.0"/' $out/plugin.json $out/package.json
  '';
  many = lib.genAttrs (map toString (lib.range 1000 1799)) (_: { });
in
testers.runNixOSTest {
  name = "pi-roam-plugins";

  nodes.machine =
    { config, ... }:
    {
      virtualisation.cores = 2;
      # Pi Roam uses up to 1.7 GB for a moment, when it builds its plugins at the start.
      virtualisation.memorySize = 4096;
      environment.systemPackages = [
        pi-roam
        sqlite
      ];

      environment.etc = {
        "pi/pi.json".text = loads pi-roam-nixos;
        "pi/nixos.json".text = makes {
          work.projects.website = { };
          personal = { };
        };
        "live.sql".text = ''
          select name from "pi.things.store:pi.things.workspaces"
          where madeByKey = 'plugin/nixos' and archivedAt = 0 order by name;
        '';
      };
      specialisation = {
        changed.configuration.environment.etc."pi/nixos.json".text = lib.mkForce (makes {
          work.projects.infra = { };
        });
        newer.configuration.environment.etc."pi/pi.json".text = lib.mkForce (loads newer);
        many.configuration.environment.etc."pi/nixos.json".text = lib.mkForce (makes many);
      };

      users.users.roam.isNormalUser = true;
      systemd.services.pi-roam = {
        wantedBy = [ "multi-user.target" ];
        # Pi Roam reads the plugins in /etc/pi only when it starts. A reload restarts it when that is safe.
        reloadIfChanged = true;
        # The test kills it more often than systemd allows.
        startLimitIntervalSec = 0;
        restartTriggers = [ config.environment.etc."pi/pi.json".source ];
        serviceConfig = {
          User = "roam";
          ExecStart = "${lib.getExe pi-roam} server";
          ExecReload = "/run/current-system/sw/bin/kill -USR2 $MAINPID";
          Restart = "always";
          KillMode = "process";
        };
      };
    };

  testScript = ''
    def switch(name):
        machine.succeed(f"/run/booted-system/specialisation/{name}/bin/switch-to-configuration test")

    def live():
        machine.wait_until_succeeds("curl -sf http://127.0.0.1:8799/")
        machine.succeed("su - roam -c 'pi-roam config check'")
        # The one that runs is the one that systemd started.
        machine.succeed(f"su - roam -c 'pi-roam status' | grep -xE '  pid +{pid()}'")
        store = "/home/roam/.local/share/pi/pis/default/server/store.sqlite"
        return machine.succeed(f"sqlite3 file:{store}?mode=ro < /etc/live.sql").split()

    def pid():
        return machine.succeed("systemctl show --property MainPID --value pi-roam").strip()

    with subtest("makes the projects in the file"):
        t.assertEqual(live(), ["personal", "website", "work"])
        first = pid()

    with subtest("cannot be switched off"):
        machine.fail("su - roam -c 'pi-roam plugin off nixos'")

    with subtest("follows a switch without a restart"):
        switch("changed")
        t.assertEqual(live(), ["infra", "work"])
        t.assertEqual(pid(), first)

    with subtest("takes a new version of a plugin, and keeps the terminals"):
        machine.succeed(
            "setsid sleep 1000 > /dev/null 2>&1 & echo $! > /tmp/terminal",
            "cat /tmp/terminal > /sys/fs/cgroup/system.slice/pi-roam.service/cgroup.procs",
        )
        switch("newer")
        machine.wait_until_succeeds("journalctl -u pi-roam | grep -F 'Scheduled restart job'")
        t.assertEqual(live(), ["personal", "website", "work"])
        machine.succeed("su - roam -c 'pi-roam plugin list' | grep -F 99.0.0")
        machine.succeed("kill -0 $(cat /tmp/terminal)")

    with subtest("restarts at once by hand, and keeps the terminals"):
        before = pid()
        machine.succeed("systemctl restart pi-roam")
        live()
        t.assertNotEqual(pid(), before)
        machine.succeed("kill -0 $(cat /tmp/terminal)")

    with subtest("makes no project twice after a crash"):
        switch("many")
        folders = "ls /home/roam/projects | wc -l"
        for _ in range(6):
            made = int(machine.succeed(folders))
            t.assertLess(made, 780, "it was done before the crash")
            machine.succeed(
                f"while [ $({folders}) -lt {made + 10} ]; do :; done",
                "systemctl kill --signal KILL pi-roam",
            )
        t.assertEqual(live(), [str(name) for name in range(1000, 1800)])
  '';
}
