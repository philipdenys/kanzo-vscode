# Changelog

All notable changes to this project will be documented in this file. See [commit-and-tag-version](https://github.com/absolute-version/commit-and-tag-version) for commit guidelines.

## [1.1.0](///compare/v1.0.0...v1.1.0) (2026-12-05)

### Features

* add a sidebar task tree 1a912a9
* add tasks from the editor 3dd671c
* apply kanzo.url and poll interval changes without a reload f50ea32
* quick add, move, drag and drop and status colours in the sidebar 3a3805b
* show the status bar count from startup 766e8ab

### Documentation

* document sidebar and shortcuts, add security note, untrack PLAN.md cce36d1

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
