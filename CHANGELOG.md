# Changelog

All notable changes to this project will be documented in this file. See [commit-and-tag-version](https://github.com/absolute-version/commit-and-tag-version) for commit guidelines.

## [1.1.0](https://github.com/philipdenys/kanzo-vscode/compare/v1.0.0...v1.1.0) (2026-12-05)

### Features

* add a sidebar task tree ([343da6c](https://github.com/philipdenys/kanzo-vscode/commit/343da6cbb38bb3ad46b72a84713d36fcb53131a8))
* add tasks from the editor ([3795116](https://github.com/philipdenys/kanzo-vscode/commit/37951160b439bcee52f29737517cd5d75845b7e8))
* apply kanzo.url and poll interval changes without a reload ([15a8e09](https://github.com/philipdenys/kanzo-vscode/commit/15a8e0952100fbeabff017a084e8707256fcd00f))
* quick add, move, drag and drop and status colours in the sidebar ([2496d8d](https://github.com/philipdenys/kanzo-vscode/commit/2496d8d7ccfdb6a6b5633af383dae2b880d66d12))
* show the status bar count from startup ([ae252da](https://github.com/philipdenys/kanzo-vscode/commit/ae252daa13c30cfefe50cfee3e076f329aa202dd))

### Documentation

* document sidebar and shortcuts, add security note, untrack PLAN.md ([20e4ce3](https://github.com/philipdenys/kanzo-vscode/commit/20e4ce35718f4e3f4631dfc7c97199caf235546a))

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
