# Kanzo Board

A simplified cards board for a local [Kanzo](https://github.com/emanuele-em/kanzo) server, inside VS Code.

## Install Kanzo first
This extension is a view on a running [Kanzo](https://github.com/emanuele-em/kanzo) server. If you do not have it yet (from Kanzo's README):

```sh
# macOS and Linux
curl -LsSf https://github.com/emanuele-em/kanzo/releases/latest/download/kanzo-installer.sh | sh
# or
brew install kanzo
```
On Windows see the [install page](https://github.com/emanuele-em/kanzo#install). Run **Kanzo: Get Started** from the command palette for these steps and the start command, and the board shows them when it cannot connect.

## Use
1. Start Kanzo: `kanzo --no-open` (default http://localhost:4242). To start it automatically at login, use `kanzo service`.
2. Run **Kanzo: Open Board** from the command palette.

Create cards with `+`, click a card to edit it and add comments, drag cards between columns.

## Settings
- `kanzo.url`: server URL (default `http://localhost:4242`).
- `kanzo.defaultProject`: project slug. Empty means the project matching the workspace folder name, else you are asked.
- `kanzo.pollIntervalMs`: change check interval (default 2000).

## Develop
```
npm install
npm run build
npm test
```
Press F5 to start an Extension Development Host. `npm run package` builds a `.vsix`.

## Releasing
Commits follow [Conventional Commits](https://www.conventionalcommits.org/) (enforced by a commit-msg hook):

| Prefix | Meaning | Version bump |
| --- | --- | --- |
| `fix:` | bug fix | patch (1.0.0 to 1.0.1) |
| `feat:` | new feature | minor (1.0.0 to 1.1.0) |
| `feat!:` or a `BREAKING CHANGE:` footer | breaking change | major |
| `docs:` `refactor:` `perf:` | listed in the changelog | none on their own |
| `chore:` `test:` `style:` | hidden from the changelog | none |

```
npm run release:dry   # preview the version, changelog and tag
npm run release       # checks, bump package.json, update CHANGELOG.md, commit, tag vX.Y.Z, build the .vsix
git push --follow-tags
```
The `.vsix` and `RELEASE_NOTES.md` are written to `dist-release/`.
