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
