import * as vscode from 'vscode';

/** From Kanzo's README (github.com/emanuele-em/kanzo). */
export const INSTALL_URL = 'https://github.com/emanuele-em/kanzo#install';
export const INSTALL_COMMAND = 'curl -LsSf https://github.com/emanuele-em/kanzo/releases/latest/download/kanzo-installer.sh | sh';
export const START_COMMAND = 'kanzo --no-open';

const SHOWN_KEY = 'kanzo.onboardingShown';

export const COMMANDS = { install: INSTALL_COMMAND, start: START_COMMAND } as const;

export async function copyCommand(which: keyof typeof COMMANDS): Promise<void> {
  await vscode.env.clipboard.writeText(COMMANDS[which]);
  vscode.window.setStatusBarMessage('Kanzo: command copied to clipboard', 2500);
}

/** Shared by "Kanzo: Get Started" and the one-time first-run message. */
export async function showGetStarted(lead: string): Promise<void> {
  const choice = await vscode.window.showInformationMessage(
    `${lead} Start it with "${START_COMMAND}" or install it first.`,
    'Open install page',
    'Copy start command',
    'Change URL',
  );
  if (choice === 'Open install page') await vscode.env.openExternal(vscode.Uri.parse(INSTALL_URL));
  else if (choice === 'Copy start command') await copyCommand('start');
  else if (choice === 'Change URL') await vscode.commands.executeCommand('workbench.action.openSettings', 'kanzo.url');
}

/** Show the help once, the first time Kanzo cannot be reached. */
export async function maybeShowFirstRunHelp(context: vscode.ExtensionContext, url: string): Promise<void> {
  if (context.globalState.get<boolean>(SHOWN_KEY)) return;
  await context.globalState.update(SHOWN_KEY, true);
  await showGetStarted(`Kanzo is not reachable at ${url}.`);
}
