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
2. The status bar shows **Kanzo: N open** as soon as VS Code starts. Click it, or run **Kanzo: Open Board**, to open the board.

On the board, create cards with `+`, click a card to edit it and add comments, and drag cards between columns.

### Sidebar
The Kanzo icon in the activity bar lists the current project's tasks grouped by status, in the same colours as the board. The project name is shown next to the title.
- Click a task to open it on the board.
- Drag tasks onto a status row, or onto another task to place them before it. Select several to move them together.
- Right-click a task to move or delete it. The `+` on the title bar or on a status row adds a task there.
- When Kanzo is not reachable, or no project is selected, the view says so and offers Retry, Get Started and Select Project.

### Add tasks from your code
- Select text, right-click and choose **Kanzo: Add Selection as Task**. The first line is the title; the rest and the file and line go in the description.
- An **Add to Kanzo** link appears above `TODO`, `FIXME`, `HACK` and `XXX` comments. Turn it off with `kanzo.todoCodeLens`.

### Commands and keybindings
| Command | Mac | Windows / Linux |
| --- | --- | --- |
| Kanzo: Add Task | `cmd+alt+k` | `ctrl+alt+k` |
| Kanzo: Move Task… | `cmd+alt+m` | `ctrl+alt+m` |

Also available from the command palette: Open Board, Refresh, Select Project, Add Selection as Task, Add TODO on This Line as Task, and Get Started. All shortcuts can be rebound in Keyboard Shortcuts.

## Settings
- `kanzo.url`: server URL (default `http://localhost:4242`). A bare `host:port` is accepted. Changes apply right away, no reload needed.
- `kanzo.defaultProject`: project slug. Empty means the saved choice, then the project matching the workspace folder name, else you are asked.
- `kanzo.pollIntervalMs`: change check interval (default 2000). Applies right away.
- `kanzo.todoCodeLens`: show the **Add to Kanzo** link above TODO-style comments (default on).

## Security
Kanzo has no authentication and speaks plain HTTP. Keep `kanzo.url` on `localhost`, or reach a remote board only over a trusted network or tunnel: task titles, descriptions and comments are sent unencrypted. The extension sends no telemetry and talks only to the URL you configure.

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
