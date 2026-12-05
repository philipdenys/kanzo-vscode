// Prints the newest section of CHANGELOG.md (used for release notes, locally and in CI).
// Usage: node scripts/release-notes.mjs [out-file]
import { readFileSync, writeFileSync } from 'node:fs';

const log = readFileSync('CHANGELOG.md', 'utf8');
const parts = log.split(/^(?=##? \[?\d)/m).filter((s) => /^##? \[?\d/.test(s));
const notes = (parts[0] ?? '').trim() + '\n';
const out = process.argv[2];
if (out) writeFileSync(out, notes);
else process.stdout.write(notes);
