# NixOS

Describe your Pi Roam in one file. This plugin makes the projects and settings in Roam the way the file says, at every start and every change.

The file is `nixos.json`, next to `pi.json` or in `/etc/pi`.

```json
{
  "folder": "/srv/projects",
  "projects": {
    "personal": {
      "ai": ["claude"],
      "mcp": ["docs", "github"],
      "projects": { "website": {}, "notes": { "folder": "/srv/notes" } }
    },
    "work": {
      "ai": ["claude-work"],
      "mcp": ["docs"],
      "tools": { "bash": false },
      "instructions": { "Style": "Write short sentences." },
      "projects": { "infra": { "tools": { "bash": true } } }
    }
  }
}
```

What you set somewhere counts there and for everything below it. The nearest one wins.

| Word                    | What                                                                                | Where      |
| ----------------------- | ----------------------------------------------------------------------------------- | ---------- |
| `projects`              | Projects, as deep as you like                                                       | everywhere |
| `folder`                | Its folder. Without a `/` in front, or without this word, it is in the folder above | everywhere |
| `ai`, `mcp`, `machines` | The ones that are on, by name. Without a list everything from above is on           | project    |
| `private`               | Hides it from other people                                                          | project    |
| `tools`                 | What agents may use, `true` or `false`                                              | everywhere |
| `files`                 | Which files agents read: `agents`, `skills`, `prompts`                              | everywhere |
| `session`               | What a session starts with: `model`, `thinking`, `shared`                           | everywhere |
| `instructions`          | Text for the agents, they add up                                                    | everywhere |
| `documents`             | A document by name. With `{ "text": "...", "once": true }` it is only the start     | everywhere |
| `widgets`, `boards`     | Widgets with their HTML, and empty boards by name                                   | everywhere |
| `machines`              | Machines over SSH: `host`, `user`, `port`, `key`, `hostKeys`                        | top        |
| `domains`               | The addresses Roam answers on. The first one is in links                            | top        |

The words in `tools` are `read`, `write`, `edit`, `bash`, `classifiers`, `images`, `terminals`, `reviews`, `ports`, `docs`, `context`, `messages`, `places`, `plugins`, `subagents` and `codemode`.

The names in `ai` and `mcp` are those in `models.json` and `mcp.json`. The machine that Roam runs on is `this-device`. A project lives on the first machine it names.

- A setting that is no longer in the file goes back to how it was before.
- A project that is no longer in the file goes to the archive, with everything in it. It comes back when you put it back.
- Another name or another place is another project. The old one is in the archive.
- A document with `once` belongs to the people in the project. It stays, also when it is no longer in the file.
- A machine that moves to another `host` or `port` needs its `hostKeys` in the file, or Roam refuses it.
- A mistake in one project does not stop the others, and a broken file changes nothing.
- `pi-roam config check` says what is wrong.
