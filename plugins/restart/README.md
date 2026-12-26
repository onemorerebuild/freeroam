# Restart

Restarts Pi Roam after a signal, as soon as no session is working. A conversation goes on by itself after a restart, but a command that an agent runs at that moment is cut off. This plugin waits for that.

While it waits, an owner sees a red bar at the top of every page, with how many sessions it waits for. **Restart now** in the bar does not wait, and neither does `systemctl restart pi-roam`.

## Send a signal

Anything on the machine can do it, with a service like this:

```sh
systemctl reload pi-roam
```

```ini
ExecStart=pi-roam server
ExecReload=kill -USR2 $MAINPID
Restart=always
KillMode=process
```

With `KillMode=process` the terminals in Pi Roam keep running during a restart. On NixOS, `reloadIfChanged = true` sends the signal when you switch to a new version. Without this plugin Pi Roam stops at once at the signal, and systemd starts it again.

Do not use `pi-roam restart` with systemd. That command starts Pi Roam itself, and then systemd cannot start it anymore.

Another plugin imports `pi-roam-restart/contract.server`:

```ts
const restart = await ctx.get(Restart, {});
await restart.ask({ why: "a new theme" }, ctx);
```

When Pi Roam would not start again, for example with a mistake in `/etc/pi/pi.json`, it keeps running and the bar says why.
