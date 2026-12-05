# Kanzo Board

A simplified cards board for a local [Kanzo](https://github.com/emanuele-em/kanzo) server, inside VS Code.

## Use
1. Start Kanzo: `kanzo --no-open` (default http://localhost:4242).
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
