# Patches

Every `.json` file here replaces one npm package of pi with a newer version, because of a security problem that pi has not fixed yet.

| Field | What |
| --- | --- |
| `package` | The npm package |
| `from` | The version pi has |
| `to` | The version we use |
| `integrity` | Its hash, from `npm view <package>@<to> dist.integrity` |
| `why` | Link to the problem |

After a change here, run `locks`.

The check `patches` fails when pi no longer has the version in `from`. Then the file can go.
