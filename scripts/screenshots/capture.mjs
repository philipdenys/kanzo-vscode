// Takes the README screenshots (macOS only) against invented demo data.
//   npm run docs:screenshots [-- --theme dark|light|both]
// Starts scripts/screenshots/demo-server.mjs, opens a clean VS Code profile with this
// extension loaded, walks through the scenes in scene-runner.cjs and captures each
// one with `screencapture -l`. Needs Screen Recording permission for the terminal.
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..');
const outDir = join(repo, 'assets', 'images');
const VSCODE = process.env.VSCODE_BIN ?? '/Applications/Visual Studio Code.app/Contents/MacOS/Code';
const PORT = 4999;
const SCENES = ['board', 'sidebar', 'drawer', 'codelens'];
// The live-sync GIF is only made once (dark), and last: it changes the demo data.
const SYNC_STEPS = [
  ['POST', '/api/tasks/7/move', { status: 'review' }],
  ['POST', '/api/tasks', { title: 'Add a dark mode toggle' }],
  ['POST', '/api/tasks/3/move', { status: 'doing' }],
  ['POST', '/api/tasks/8/move', { status: 'done' }],
];
const GIF_WIDTH = 1000;
const FRAME_SECONDS = 1.4;
const THEMES = { dark: 'Default Dark Modern', light: 'Default Light Modern' };
const MAX_WIDTH = 1600;

const themeArg = process.argv.includes('--theme') ? process.argv[process.argv.indexOf('--theme') + 1] : 'both';
const themes = themeArg === 'both' ? Object.keys(THEMES) : [themeArg];
if (themes.some((t) => !THEMES[t])) throw new Error(`Unknown theme "${themeArg}" (use dark, light or both)`);
if (process.platform !== 'darwin') throw new Error('The screenshot script only supports macOS.');
if (!existsSync(VSCODE)) throw new Error(`VS Code not found at ${VSCODE} (set VSCODE_BIN).`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const example = `interface Invoice {
  id: string;
  total: number;
}

const invoices: Invoice[] = [{ id: 'INV-1', total: 120 }];

export function exportInvoice(id: string) {
  // TODO: add page breaks for invoices with more than 20 line items
  const invoice = invoices.find((i) => i.id === id);
  if (!invoice) throw new Error(\`Unknown invoice \${id}\`);

  // FIXME: totals are rounded per line instead of once at the end
  return \`PDF for \${invoice.id}: \${invoice.total}\`;
}
`;

function settings(theme) {
  return {
    'workbench.colorTheme': THEMES[theme],
    'window.autoDetectColorScheme': false,
    'window.zoomLevel': 0,
    'window.restoreWindows': 'none',
    'window.title': '${rootName}',
    'window.commandCenter': false,
    'kanzo.url': `http://127.0.0.1:${PORT}`,
    'kanzo.defaultProject': 'kanzo-demo',
    'security.workspace.trust.enabled': false,
    'workbench.startupEditor': 'none',
    'workbench.tips.enabled': false,
    'workbench.enableExperiments': false,
    'workbench.secondarySideBar.defaultVisibility': 'hidden',
    'chat.disableAIFeatures': true,
    'chat.commandCenter.enabled': false,
    'telemetry.telemetryLevel': 'off',
    'update.mode': 'none',
    'extensions.autoCheckUpdates': false,
    'editor.minimap.enabled': false,
    'editor.fontSize': 14,
    'editor.codeLens': true,
    'git.enabled': false,
    'kanzo.pollIntervalMs': 500,
  };
}

const hasFfmpeg = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;
if (!hasFfmpeg) console.log('ffmpeg not found: skipping the live-sync GIF (brew install ffmpeg).');

async function call(method, path, body) {
  const res = await fetch(`http://127.0.0.1:${PORT}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}`);
}

/** Frame 0, then one frame after each change to the demo server, assembled into a GIF. */
async function makeSyncGif(shots, grab) {
  const frames = [];
  const take = (i) => {
    const g = grab(`sync${i}`, GIF_WIDTH);
    execFileSync('sips', ['-Z', String(GIF_WIDTH), g.raw, '--out', join(shots, `frame${i}.png`)], { stdio: 'ignore' });
    frames.push(i);
  };
  take(0);
  for (const [method, path, body] of SYNC_STEPS) {
    await call(method, path, body);
    await sleep(2200); // poll (0.5 s) + render
    take(frames.length);
  }
  const gif = join(outDir, 'live-sync.gif');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(1 / FRAME_SECONDS), '-i', join(shots, 'frame%d.png'),
    '-vf', `scale=${GIF_WIDTH}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5`,
    '-loop', '0', gif]);
  console.log('captured live-sync.gif');
}

async function shoot(theme) {
  const root = mkdtempSync(join(tmpdir(), 'kanzo-shots-'));
  const workspace = join(root, 'kanzo-demo');
  const shots = join(root, 'shots');
  mkdirSync(join(workspace, 'src'), { recursive: true });
  mkdirSync(join(root, 'ud', 'User'), { recursive: true });
  mkdirSync(shots);
  writeFileSync(join(workspace, 'src', 'example.ts'), example);
  writeFileSync(join(root, 'ud', 'User', 'settings.json'), JSON.stringify(settings(theme), null, 2));

  const server = spawn(process.execPath, [join(here, 'demo-server.mjs'), String(PORT)], { stdio: 'inherit' });
  const scenes = theme === 'dark' && hasFfmpeg ? [...SCENES, 'sync'] : SCENES;
  const code = spawn(VSCODE, [
    '--user-data-dir', join(root, 'ud'),
    '--extensions-dir', join(root, 'ext'),
    '--disable-workspace-trust',
    `--extensionDevelopmentPath=${repo}`,
    `--extensionTestsPath=${join(here, 'scene-runner.cjs')}`,
    '--new-window', workspace,
  ], { env: { ...process.env, KANZO_SHOT_DIR: shots, KANZO_SCENES: scenes.join(','), KANZO_EXAMPLE_FILE: join(workspace, 'src', 'example.ts') }, stdio: 'ignore' });
  let exited = false;
  code.on('exit', () => { exited = true; });

  try {
    mkdirSync(outDir, { recursive: true });
    for (const scene of scenes) {
      const ready = join(shots, `ready-${scene}`);
      for (let i = 0; i < 900 && !existsSync(ready); i++) {
        if (exited) throw new Error(`VS Code exited before scene "${scene}"`);
        await sleep(100);
      }
      if (!existsSync(ready)) throw new Error(`Timed out waiting for scene "${scene}"`);
      const grab = (name, width) => {
        const id = execFileSync('swift', [join(here, 'window-id.swift'), 'kanzo-demo'], { encoding: 'utf8' }).trim();
        const raw = join(shots, `${name}-raw.png`);
        execFileSync('screencapture', ['-x', '-o', `-l${id}`, raw]);
        execFileSync('swift', [join(here, 'redact-title.swift'), raw]);
        return { raw, out: join(shots, `${name}.png`), width };
      };
      if (scene === 'sync') {
        await makeSyncGif(shots, grab);
      } else {
        const g = grab(scene, MAX_WIDTH);
        const out = join(outDir, `${scene}-${theme}.png`);
        execFileSync('sips', ['-Z', String(MAX_WIDTH), g.raw, '--out', out], { stdio: 'ignore' });
        console.log(`captured ${scene}-${theme}.png`);
      }
      writeFileSync(join(shots, `done-${scene}`), '');
    }
  } finally {
    await sleep(1500);
    code.kill('SIGTERM');
    server.kill('SIGTERM');
    await sleep(500);
    rmSync(root, { recursive: true, force: true });
  }
}

for (const theme of themes) await shoot(theme);
console.log(`Done. Images are in ${outDir}`);
