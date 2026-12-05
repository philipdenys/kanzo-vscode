# Changelog

All notable changes to this project will be documented in this file. See [commit-and-tag-version](https://github.com/absolute-version/commit-and-tag-version) for commit guidelines.

## [1.1.0](https://github.com/philipdenys/kanzo-vscode/compare/v1.0.0...v1.1.0) (2026-12-05)

### Features

* add a sidebar task tree ([e89b728](https://github.com/philipdenys/kanzo-vscode/commit/e89b7285a4a753113d4017a4d8f7c29caad9dbbe))
* add tasks from the editor ([f639005](https://github.com/philipdenys/kanzo-vscode/commit/f63900571ce82644408a2855db7135d517fa880b))
* apply kanzo.url and poll interval changes without a reload ([8ed84b3](https://github.com/philipdenys/kanzo-vscode/commit/8ed84b30468dc14ffd07973c099aee993ab3c029))
* quick add, move, drag and drop and status colours in the sidebar ([7bb8857](https://github.com/philipdenys/kanzo-vscode/commit/7bb88575dd52e12966e06fc1651bd57cffb16a5a))
* show the status bar count from startup ([96052b2](https://github.com/philipdenys/kanzo-vscode/commit/96052b218fdfd29700605288ce3ae14365885f3f))

### Documentation

* document sidebar and shortcuts, add security note, untrack PLAN.md ([6857ba7](https://github.com/philipdenys/kanzo-vscode/commit/6857ba713a8155439973724fa784ed4f449bf853))

## 1.0.0 (2026-12-05)

First stable release.

### Features
* Board in an editor tab with columns per status, including Kanzo's optional Backlog column
* Create, edit, move (drag and drop) and delete cards; comments with clickable links
* Card drawer with title, status, description and comments
* Live refresh by polling the Kanzo change counter
* Project picker that marks and preselects the current project
* Header shows the Kanzo server and opens the `kanzo.url` setting
* Keyboard support: arrow-key navigation between cards (roving tabindex) and keyboard card moves
* Horizontal scroll minimap, shown only when the board overflows
* Collapsible Done column; theme-aware colors and status dots
* Onboarding for users without Kanzo, and an offline screen that retries automatically; a blank URL falls back to the default
* Status bar item with the open task count

### Bug fixes
* Drawer edit safety, focus handling and drag lock
* Inline styles blocked by the CSP

## 0.0.1
- Initial version: editor-tab board with create, edit, move, comment.
