// One-command release: checks, version bump + changelog + tag, then the .vsix.
// Usage: npm run release [-- --dry-run | --release-as 1.0.0]
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const run = (cmd) => execSync(cmd, { stdio: 'inherit' });
const out = (cmd) => execSync(cmd, { encoding: 'utf8' }).trim();

if (!dry && out('git status --porcelain')) {
  console.error('Working tree is not clean. Commit or stash first.');
  process.exit(1);
}

run('npm run typecheck');
run('npm test');
run('npm run build');
run(`npx commit-and-tag-version ${args.join(' ')}`);
if (dry) process.exit(0);

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
mkdirSync('dist-release', { recursive: true });
run(`npx vsce package --no-dependencies --no-rewrite-relative-links -o dist-release/kanzo-vscode-${version}.vsix`);

// Latest changelog section = text between the first two "## " headings.
const log = readFileSync('CHANGELOG.md', 'utf8');
const parts = log.split(/^(?=##? \[?\d)/m).filter((s) => /^##? \[?\d/.test(s));
writeFileSync('dist-release/RELEASE_NOTES.md', (parts[0] ?? '').trim() + '\n');
console.log(`\nReleased v${version}. Artifacts in dist-release/. Push with: git push --follow-tags`);
