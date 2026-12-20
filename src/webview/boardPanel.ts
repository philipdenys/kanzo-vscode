import * as crypto from 'node:crypto';
import * as vscode from 'vscode';
import { BoardStore } from '../store/boardStore';
import { copyCommand } from '../onboarding';
import { parseWebviewMessage, type WebviewMessage } from './protocol';
import { validateSettings, type KanzoSettings } from '../settings';

export interface PanelHooks {
  onRetry: () => Promise<void> | void;
  onSelectProject: () => Promise<void> | void;
}

/** One editor-tab webview showing the board. Re-uses the tab if already open. */
export class BoardPanel {
  private static current: BoardPanel | undefined;

  static isOpen(): boolean {
    return BoardPanel.current !== undefined;
  }

  /** Open the card drawer for a task (queued until the webview is ready). */
  static focusTask(id: number): void {
    BoardPanel.current?.requestFocus(id);
  }

  static show(extensionUri: vscode.Uri, store: BoardStore, hooks: PanelHooks): void {
    if (BoardPanel.current) {
      BoardPanel.current.panel.reveal();
      return;
    }
    const panel = vscode.window.createWebviewPanel('kanzoBoard', 'Kanzo Board', vscode.ViewColumn.Active, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'media')],
    });
    BoardPanel.current = new BoardPanel(panel, extensionUri, store, hooks);
  }

  private readonly disposables: vscode.Disposable[] = [];
  private webviewReady = false;
  private pendingFocus: number | undefined;

  private requestFocus(id: number): void {
    this.panel.reveal();
    if (this.webviewReady) this.post({ type: 'focusTask', id });
    else this.pendingFocus = id;
  }

  private constructor(
    private readonly panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    private readonly store: BoardStore,
    private readonly hooks: PanelHooks,
  ) {
    panel.webview.html = this.html(extensionUri);
    panel.webview.onDidReceiveMessage((raw) => void this.onMessage(raw), null, this.disposables);
    panel.onDidDispose(() => this.dispose(), null, this.disposables);
  }

  private dispose(): void {
    BoardPanel.current = undefined;
    while (this.disposables.length) this.disposables.pop()?.dispose();
  }

  private post(message: unknown): void {
    void this.panel.webview.postMessage(message);
  }

  private async onMessage(raw: unknown): Promise<void> {
    const msg = parseWebviewMessage(raw);
    if (!msg) return;
    try {
      await this.handle(msg);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.post({ type: 'error', message });
      void this.store.refresh(); // resync the UI after a failed edit
    }
  }

  private async handle(msg: WebviewMessage): Promise<void> {
    switch (msg.type) {
      case 'ready':
        // Subscribe only once the webview can receive messages.
        this.disposables.push({ dispose: this.store.subscribe((state) => this.post({ type: 'state', state })) });
        this.webviewReady = true;
        if (this.pendingFocus !== undefined) this.post({ type: 'focusTask', id: this.pendingFocus });
        this.pendingFocus = undefined;
        return;
      case 'retry':
        return this.hooks.onRetry();
      case 'selectProject':
        return this.hooks.onSelectProject();
      case 'openSettings':
        await vscode.commands.executeCommand('workbench.action.openSettings', 'kanzo.url');
        return;
      case 'getSettings':
        this.post({ type: 'settings', values: this.readSettings() });
        return;
      case 'saveSettings': {
        const result = validateSettings(msg.values);
        if (!result.ok) {
          this.post({ type: 'error', message: result.error });
          return;
        }
        const config = vscode.workspace.getConfiguration('kanzo');
        const v = result.value;
        await config.update('url', v.url || undefined, vscode.ConfigurationTarget.Global);
        await config.update('defaultProject', v.defaultProject || undefined, vscode.ConfigurationTarget.Global);
        await config.update('pollIntervalMs', v.pollIntervalMs, vscode.ConfigurationTarget.Global);
        await config.update('todoCodeLens', v.todoCodeLens, vscode.ConfigurationTarget.Global);
        await config.update('notifyEscalations', v.notifyEscalations, vscode.ConfigurationTarget.Global);
        await config.update('showTodoBadge', v.showTodoBadge, vscode.ConfigurationTarget.Global);
        // extension.ts watches these keys and applies a new URL or interval by itself.
        this.post({ type: 'settings', values: this.readSettings(), saved: true });
        return;
      }
      case 'copyCommand':
        return copyCommand(msg.which);
      case 'create':
        await this.store.createTask(msg.title, msg.status);
        return;
      case 'update':
        await this.store.updateTask(msg.id, {
          title: msg.title,
          description: msg.description,
          priority: msg.priority,
          tags: msg.tags?.join(', '),
          url: msg.url,
          human: msg.human,
          waits_on: msg.waitsOn?.join(', '),
        });
        return this.sendDetail(msg.id);
      case 'move':
        return this.store.moveTask(msg.id, { status: msg.status, before: msg.before });
      case 'comment':
        await this.store.addComment(msg.id, msg.body);
        return this.sendDetail(msg.id);
      case 'addImage':
        await this.store.addImage(msg.id, Buffer.from(msg.data, 'base64'), msg.mime);
        return this.sendDetail(msg.id);
      case 'removeImage': {
        // confirm() is not available in webviews, so ask from the host.
        const ok = await vscode.window.showWarningMessage('Remove this image from the card?', { modal: true, detail: 'The image is detached and deleted from Kanzo.' }, 'Remove');
        if (ok !== 'Remove') return;
        await this.store.removeImage(msg.imageId);
        return this.sendDetail(msg.id);
      }
      case 'openTask':
        return this.sendDetail(msg.id);
      case 'openLink': {
        const uri = vscode.Uri.parse(msg.url);
        // Local files open in the editor; web links open in the browser.
        if (uri.scheme === 'file') await vscode.commands.executeCommand('vscode.open', uri);
        else await vscode.env.openExternal(uri);
        return;
      }
      case 'delete': {
        // confirm() is not available in webviews, so ask from the host.
        const ok = await vscode.window.showWarningMessage(`Delete task #${msg.id}?`, { modal: true }, 'Delete');
        if (ok !== 'Delete') return;
        await this.store.deleteTask(msg.id);
        this.post({ type: 'deleted', id: msg.id });
        return;
      }
    }
  }

  private readSettings(): KanzoSettings {
    const config = vscode.workspace.getConfiguration('kanzo');
    return {
      url: config.get<string>('url', 'http://localhost:4242'),
      defaultProject: config.get<string>('defaultProject', ''),
      pollIntervalMs: config.get<number>('pollIntervalMs', 2000),
      todoCodeLens: config.get<boolean>('todoCodeLens', true),
      notifyEscalations: config.get<boolean>('notifyEscalations', true),
      showTodoBadge: config.get<boolean>('showTodoBadge', true),
    };
  }

  private async sendDetail(id: number): Promise<void> {
    this.post({ type: 'detail', detail: await this.store.getTask(id), serverUrl: this.store.serverUrl });
  }

  private html(extensionUri: vscode.Uri): string {
    const webview = this.panel.webview;
    const nonce = crypto.randomBytes(16).toString('base64');
    const css = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'board.css'));
    const js = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'board.js'));
    const linkJs = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'linkify.js'));
    const navJs = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'nav.js'));
    const prioJs = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'priority.js'));
    const fieldsJs = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'fields.js'));
    const miniJs = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'minimap.js'));
    const dropJs = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'drop.js'));
    const csp = [
      "default-src 'none'",
      `style-src ${webview.cspSource}`,
      `script-src 'nonce-${nonce}'`,
      `img-src ${new URL(this.store.serverUrl).origin}`,
    ].join('; ');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${css}">
<title>Kanzo Board</title>
</head>
<body>
<div id="app"></div>
<script nonce="${nonce}" src="${linkJs}"></script>
<script nonce="${nonce}" src="${navJs}"></script>
<script nonce="${nonce}" src="${prioJs}"></script>
<script nonce="${nonce}" src="${fieldsJs}"></script>
<script nonce="${nonce}" src="${miniJs}"></script>
<script nonce="${nonce}" src="${dropJs}"></script>
<script nonce="${nonce}" src="${js}"></script>
</body>
</html>`;
  }
}
