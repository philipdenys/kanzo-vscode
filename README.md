<div align="center">

<img src="assets/banner.png" alt="Illustration of a four-column kanban board with a card being dragged, next to the name Kanzo" width="100%">

# Kanzo for VS Code

**Your local Kanzo board, inside the editor: sidebar, board tab, status bar, and tasks straight from your code.**

[![Release](https://img.shields.io/github/v/release/philipdenys/kanzo-vscode?display_name=tag&sort=semver)](https://github.com/philipdenys/kanzo-vscode/releases/latest)
[![CI](https://github.com/philipdenys/kanzo-vscode/actions/workflows/ci.yml/badge.svg)](https://github.com/philipdenys/kanzo-vscode/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/philipdenys/kanzo-vscode)](LICENSE)
[![VS Code](https://img.shields.io/badge/VS%20Code-%E2%89%A5%201.85-007ACC)](https://code.visualstudio.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)](tsconfig.json)

[Features](#features) · [Install](#install) · [Quick start](#quick-start) · [Settings](#settings) · [Commands](#commands) · [Troubleshooting](#troubleshooting) · [Contributing](CONTRIBUTING.md)

</div>

## Overview

[Kanzo](https://github.com/emanuele-em/kanzo) is a local kanban board server. This extension is a view on a running Kanzo, so you can see and move your tasks without leaving VS Code.

- **What it does:** shows the current Kanzo project as a board tab and as a sidebar tree, and lets you create tasks from the code you are reading.
- **Who it is for:** developers who already use (or want to try) Kanzo and keep their task list next to their code.
- **What it is not:** a standalone task manager. Without a Kanzo server there is nothing to show; the extension explains how to install and start one.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/images/board-dark.png">
  <img alt="The Kanzo board in a VS Code editor tab, with columns from Backlog to Done and a card count in the status bar" src="assets/images/board-light.png">
</picture>

## Features

### A board in an editor tab
Create cards with `+`, click a card to edit it and add comments, and drag cards between columns.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/images/drawer-dark.png">
  <img alt="A card open in the drawer, showing its status, title, description and comments" src="assets/images/drawer-light.png">
</picture>

### A sidebar with drag and drop
The Kanzo icon in the activity bar lists the current project's tasks grouped by status, in the same colours as the board.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/images/sidebar-dark.png">
  <img alt="The Kanzo sidebar listing tasks grouped by status next to the board" src="assets/images/sidebar-light.png">
</picture>

- Click a task to open it on the board.
- Drag tasks onto a status row, or onto another task to place them before it. Select several to move them together.
- Right-click a task to move or delete it. The `+` on the title bar or on a status row adds a task there.

### Live sync
The board, sidebar and status bar follow the server. A change made anywhere (another window, the Kanzo web UI, a script) shows up within one poll interval, 2 seconds by default.

![Animation: cards move between columns and a new card appears; the board and sidebar update together](assets/images/live-sync.gif)

*Recorded against a demo server with invented tasks.*

### Add tasks from your code
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/images/codelens-dark.png">
  <img alt="An Add to Kanzo link above TODO and FIXME comments in a source file" src="assets/images/codelens-light.png">
</picture>

- Select text, right-click and choose **Kanzo: Add Selection as Task**. The first line is the title; the rest, plus the file and line, go in the description.
- An **Add to Kanzo** link appears above `TODO`, `FIXME`, `HACK` and `XXX` comments. Turn it off with `kanzo.todoCodeLens`.

### Also included
- **Status bar:** **Kanzo: N open** from the moment VS Code starts. Click it to open the board.
- **Keyboard:** add a task with `cmd/ctrl+alt+k`, move one with `cmd/ctrl+alt+m`.
- **Onboarding:** when Kanzo is unreachable or no project is selected, the board and sidebar say so and offer Retry, Get Started and Select Project.
- **Live settings:** changing the URL or poll interval applies right away, no reload.

## How it works

<img src="assets/workflow.png" alt="Illustration: the Kanzo server and the extension, which feeds the board, sidebar, status bar and editor actions" width="100%">

The extension talks to the Kanzo HTTP API at `kanzo.url`, polls for changes, and renders the result in the board, the sidebar and the status bar. Edits you make go back to the same server.

## Install

The extension is **not published on the Visual Studio Marketplace yet**. Install it from a release:

1. Download `kanzo-vscode-<version>.vsix` from the [latest release](https://github.com/philipdenys/kanzo-vscode/releases/latest).
2. Install it:
   ```sh
   code --install-extension kanzo-vscode-<version>.vsix
   ```
   or in VS Code: Extensions view, `…` menu, **Install from VSIX…**.

### Kanzo itself
You also need a running Kanzo server (from [Kanzo's README](https://github.com/emanuele-em/kanzo)):

```sh
# macOS and Linux
curl -LsSf https://github.com/emanuele-em/kanzo/releases/latest/download/kanzo-installer.sh | sh
# or
brew install kanzo
```
On Windows see Kanzo's [install page](https://github.com/emanuele-em/kanzo#install). Run **Kanzo: Get Started** from the command palette for these steps.

## Quick start

1. Start Kanzo: `kanzo --no-open` (default `http://localhost:4242`). To start it at login, use `kanzo service`.
2. Open a folder in VS Code. The status bar shows **Kanzo: N open**.
3. If asked, pick a project (or run **Kanzo: Select Project**). By default the project matching the workspace folder name is used.
4. Click the status bar item, or run **Kanzo: Open Board**.

## Usage examples

- **Capture a TODO:** click **Add to Kanzo** above a `// TODO` comment; the task lands in the sidebar with the file and line in its description.
- **Quick add:** `cmd/ctrl+alt+k`, type a title, pick a status.
- **Re-plan fast:** select several tasks in the sidebar and drag them onto **Review** or **Done**.
- **Point at another server:** set `kanzo.url`, for example to `localhost:5000` (a bare `host:port` is accepted).

## Use with Claude Code

A Claude Code plugin in [claude-plugin/](claude-plugin) lets Claude read and manage your Kanzo cards (through Kanzo's built-in MCP endpoint) and keeps the board in step with its work (`/kanzo:kanzo-sync on`).

```bash
claude plugin marketplace add philipdenys/kanzo-vscode
claude plugin install kanzo@kanzo
```

To try it from a clone: `claude --plugin-dir ./claude-plugin`.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `kanzo.url` | `http://localhost:4242` | Base URL of the Kanzo server. |
| `kanzo.defaultProject` | empty | Project slug to open. Empty means your saved choice, then the project matching the workspace folder name, else you are asked. |
| `kanzo.pollIntervalMs` | `2000` | How often to check the server for changes (minimum 500). |
| `kanzo.todoCodeLens` | `true` | Show **Add to Kanzo** above TODO, FIXME, HACK and XXX comments. |

## Commands

| Command | Shortcut (Mac / Win, Linux) |
| --- | --- |
| Kanzo: Open Board | |
| Kanzo: Refresh | |
| Kanzo: Select Project | |
| Kanzo: Get Started | |
| Kanzo: Add Task | `cmd+alt+k` / `ctrl+alt+k` |
| Kanzo: Move Task… | `cmd+alt+m` / `ctrl+alt+m` |
| Kanzo: Add Selection as Task | (also in the editor context menu) |
| Kanzo: Add TODO on This Line as Task | |

Sidebar context menu: **Open Task**, **Move to…**, **Delete Task**. Shortcuts can be rebound in Keyboard Shortcuts.

## Requirements and compatibility

| | |
| --- | --- |
| VS Code | 1.85 or newer |
| Kanzo | A running server; the API types follow Kanzo v0.4.3 |
| Tested in CI | Linux, Node 22: typecheck, unit tests, build, package |
| Tested by hand | macOS only. Windows and Linux are not manually tested |
| Untrusted workspaces | Supported |
| Virtual workspaces | Not supported |
| Remote (SSH, containers, WSL) | `localhost` means the machine the extension host runs on, so point `kanzo.url` at a reachable server |

## Known limitations

- Kanzo has no authentication and speaks plain HTTP. Keep `kanzo.url` on `localhost`, or use a trusted network or tunnel: titles, descriptions and comments are sent unencrypted.
- One project is shown at a time; switch with **Kanzo: Select Project**.
- Not published on the Marketplace yet.

## Privacy

No telemetry. The extension talks only to the Kanzo URL you configure; links you click (for example the Kanzo install page) open in your browser.

## Troubleshooting

**The board says Kanzo is not reachable.** Check that the server is running (`kanzo --no-open`) and that `kanzo.url` matches. Then click Retry or run **Kanzo: Refresh**.

**No project is selected, or it is the wrong one.** Run **Kanzo: Select Project**, or set `kanzo.defaultProject`.

**Changes show up slowly.** Lower `kanzo.pollIntervalMs` (minimum 500).

**No Add to Kanzo link above TODO comments.** Check that `kanzo.todoCodeLens` is on. The comment must start with `TODO`, `FIXME`, `HACK` or `XXX`.

**The status bar item is missing.** The extension activates when VS Code finishes starting; run **Kanzo: Open Board** once to confirm it is installed and enabled.

## Contributing and changelog

See [CONTRIBUTING.md](CONTRIBUTING.md) to build, test and release, and [CHANGELOG.md](CHANGELOG.md) for what changed in each version.

## License

[MIT](LICENSE)
