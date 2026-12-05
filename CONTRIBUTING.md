# Contributing

## Develop
```sh
npm install
npm run build
npm test
```
Press F5 to start an Extension Development Host (with Kanzo running, default `http://localhost:4242`). `npm run package` builds a `.vsix`. `npm run typecheck` runs the type checker.

Please try a change in the Extension Development Host before committing it; passing unit tests is not enough for UI behaviour.

## README images
The images in `assets/images/` are generated, with invented demo data, by:

```sh
npm run docs:screenshots
```

- macOS only. Your terminal needs **Screen Recording** permission.
- `ffmpeg` must be installed (it builds `live-sync.gif`).
- It starts a fake Kanzo server, opens a clean VS Code profile with the extension loaded, and writes dark and light PNGs plus the GIF.

`assets/*.svg` (banner, workflow, icon) are hand-made illustrations, not screenshots.

## Commits
Commits follow [Conventional Commits](https://www.conventionalcommits.org/), enforced by a commit-msg hook (commitlint, husky).

| Prefix | Meaning | Version bump |
| --- | --- | --- |
| `fix:` | bug fix | patch (1.0.0 to 1.0.1) |
| `feat:` | new feature | minor (1.0.0 to 1.1.0) |
| `feat!:` or a `BREAKING CHANGE:` footer | breaking change | major |
| `docs:` `refactor:` `perf:` | listed in the changelog | none on their own |
| `chore:` `test:` `style:` | hidden from the changelog | none |

## Releasing
```sh
npm run release:dry   # preview the version, changelog and tag
npm run release       # checks, bump package.json, update CHANGELOG.md, commit, tag vX.Y.Z, build the .vsix
git push --follow-tags
```
The `.vsix` and `RELEASE_NOTES.md` are written to `dist-release/`.

## CI
- `ci.yml` (pushes and pull requests): Node 22 on Linux, typecheck, tests, build, package; commitlint on pull requests.
- `release.yml` (tags `v*`): builds the `.vsix` and creates the GitHub release with it attached.
