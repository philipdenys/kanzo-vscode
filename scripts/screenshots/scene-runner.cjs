// Runs INSIDE the VS Code window (as an extension test runner). It sets up each
// README scene with real commands, then tells capture.mjs it is ready by writing
// <dir>/ready-<scene> and waits for <dir>/done-<scene> before moving on.
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');

const dir = process.env.KANZO_SHOT_DIR;
const exampleFile = process.env.KANZO_EXAMPLE_FILE;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, ...args) => vscode.commands.executeCommand(cmd, ...args);

async function scene(name, setup) {
  await setup();
  await sleep(2500); // let webviews and the tree settle
  fs.writeFileSync(path.join(dir, `ready-${name}`), '');
  const done = path.join(dir, `done-${name}`);
  for (let i = 0; i < 600 && !fs.existsSync(done); i++) await sleep(100);
}

/** Focus the Kanzo tree and open the n-th row (0-based) the way a click would. */
async function openRow(n) {
  await run('workbench.view.extension.kanzo');
  await run('kanzo.tasks.focus');
  await sleep(500);
  await run('list.focusFirst');
  for (let i = 0; i < n; i++) await run('list.focusDown');
  await run('list.select');
}

const SCENES = {
  // Board across the full width.
  board: async () => {
    await run('workbench.action.closeSidebar');
    await run('kanzo.openBoard');
  },
  // Sidebar tree next to the board.
  sidebar: async () => {
    await run('workbench.view.extension.kanzo');
    await run('kanzo.tasks.focus');
  },
  // Card drawer: row 8 is "Build the invoice PDF export" (first task under DOING).
  drawer: async () => {
    await openRow(8);
    await sleep(1500);
    await run('workbench.action.closeSidebar');
  },
  // Add-from-code: a TODO with the "Add to Kanzo" lens and the status bar count.
  codelens: async () => {
    await run('workbench.action.closeAllEditors');
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(exampleFile));
    const editor = await vscode.window.showTextDocument(doc, { preview: false });
    const line = doc.getText().split('\n').findIndex((l) => l.includes('TODO'));
    const pos = new vscode.Position(Math.max(line, 0), 0);
    editor.selection = new vscode.Selection(pos, pos);
    editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
  },
  // Live sync: board and sidebar side by side. capture.mjs changes the demo server
  // between frames and the extension picks the changes up by itself.
  sync: async () => {
    await run('workbench.action.closeAllEditors');
    await run('kanzo.openBoard');
    await run('workbench.view.extension.kanzo');
    await run('kanzo.tasks.focus');
  },
};

exports.run = async function () {
  const ext = vscode.extensions.getExtension('local.kanzo-vscode');
  await ext.activate();
  await sleep(3000); // first poll fills the status bar and the tree
  await run('workbench.action.closeAllEditors');
  await run('workbench.action.closePanel');
  await run('workbench.action.closeAuxiliaryBar');

  const names = (process.env.KANZO_SCENES || 'board,sidebar,drawer,codelens').split(',');
  for (const name of names) await scene(name, SCENES[name]);
};
