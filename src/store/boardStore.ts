import { KanzoApiError, KanzoClient, KanzoUnreachableError } from '../api/client';
import type { BoardResponse, Comment, MoveTaskBody, Task, TaskDetailResponse, UpdateTaskBody } from '../api/types';

export type BoardState =
  | { kind: 'idle' }
  | { kind: 'loading'; project: string }
  | { kind: 'ready'; project: string; board: BoardResponse; url: string; waiting: number[] }
  | { kind: 'unreachable'; project: string | undefined; url: string; checkedAt: number }
  | { kind: 'error'; project: string | undefined; message: string };

export type Listener = (state: BoardState) => void;

/**
 * Shared board state. Consumers (the webview panel now, a sidebar TreeView
 * later) call subscribe() and render whatever state they get. No `vscode`
 * imports here so it stays unit-testable.
 */
export class BoardStore {
  private state: BoardState = { kind: 'idle' };
  private listeners = new Set<Listener>();
  private project: string | undefined;
  private lastChanges: string | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private polling = false;
  private idleHandler: (() => void | Promise<void>) | undefined;
  private refreshing: { project: string | undefined; promise: Promise<void> } | undefined;

  constructor(
    private client: KanzoClient,
    private baseUrl: string,
  ) {}

  getState(): BoardState {
    return this.state;
  }

  getProject(): string | undefined {
    return this.project;
  }

  /** Calls the listener immediately with the current state. Returns an unsubscribe fn. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  /** Switch to another server. The old project may not exist there, so start clean. */
  setServer(url: string): void {
    this.client.setBaseUrl(url);
    this.baseUrl = url;
    this.project = undefined;
    this.lastChanges = undefined;
    this.refreshing = undefined;
    this.set({ kind: 'idle' });
  }

  async setProject(slug: string): Promise<void> {
    this.project = slug;
    this.lastChanges = undefined;
    this.set({ kind: 'loading', project: slug });
    await this.refresh();
  }

  /** Refetch the board. Concurrent calls for the same project share one request. */
  refresh(): Promise<void> {
    const project = this.project;
    const inflight = this.refreshing;
    if (inflight && inflight.project === project) return inflight.promise;
    const entry = {
      project,
      promise: this.doRefresh().finally(() => {
        if (this.refreshing === entry) this.refreshing = undefined;
      }),
    };
    this.refreshing = entry;
    return entry.promise;
  }

  /** Called on every poll tick while no project is selected (e.g. the first connection failed). */
  setIdleHandler(handler: () => void | Promise<void>): void {
    this.idleHandler = handler;
  }

  startPolling(intervalMs: number): void {
    this.stopPolling();
    this.timer = setInterval(() => void this.poll(), intervalMs);
  }

  stopPolling(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  dispose(): void {
    this.stopPolling();
    this.listeners.clear();
  }

  // ---- Mutations: call the server, then refetch so every view agrees ----

  async createTask(title: string, status: Task['status'] = 'todo', description?: string): Promise<Task> {
    const project = this.requireProject();
    const task = await this.client.createTask({ project, title, ...(description ? { description } : {}) });
    if (status !== 'todo') await this.client.moveTask(task.id, { status });
    await this.refresh();
    return task;
  }

  async updateTask(id: number, body: UpdateTaskBody): Promise<void> {
    await this.client.updateTask(id, body);
    await this.refresh();
  }

  async moveTask(id: number, body: MoveTaskBody): Promise<void> {
    await this.client.moveTask(id, body);
    await this.refresh();
  }

  async deleteTask(id: number): Promise<void> {
    await this.client.deleteTask(id);
    await this.refresh();
  }

  async addComment(taskId: number, body: string): Promise<Comment> {
    const comment = await this.client.addComment(taskId, { body });
    await this.refresh();
    return comment;
  }

  /** Save pasted image bytes on the server and attach them to the task. */
  async addImage(taskId: number, bytes: Uint8Array, mime: string): Promise<void> {
    const { file } = await this.client.saveImage(bytes, mime);
    await this.client.attachImage(taskId, file);
    await this.refresh();
  }

  async removeImage(imageId: number): Promise<void> {
    await this.client.deleteImage(imageId);
    await this.refresh();
  }

  get serverUrl(): string {
    return this.baseUrl;
  }

  getTask(id: number): Promise<TaskDetailResponse> {
    return this.client.getTask(id);
  }

  // ---- internals ----

  private requireProject(): string {
    if (!this.project) throw new Error('No project selected');
    return this.project;
  }

  private async poll(): Promise<void> {
    if (!this.project) {
      void this.idleHandler?.();
      return;
    }
    if (this.polling) return;
    this.polling = true;
    try {
      const { changes } = await this.client.getChanges();
      // Also refresh while unreachable/error, so the board recovers by itself.
      if (changes !== this.lastChanges || this.state.kind !== 'ready') await this.refresh();
    } catch (err) {
      this.fail(err);
    } finally {
      this.polling = false;
    }
  }

  private async doRefresh(): Promise<void> {
    const project = this.project;
    if (!project) return;
    try {
      const [board, waiting] = await Promise.all([
        this.client.getBoard(project),
        // Dimming waiting cards is a nicety: an older server without is:waiting must not break the board.
        this.client.getWaitingIds(project).catch(() => [] as number[]),
      ]);
      if (this.project !== project) return; // project switched meanwhile
      this.lastChanges = board.changes;
      this.set({ kind: 'ready', project, board, url: this.baseUrl, waiting });
    } catch (err) {
      this.fail(err);
    }
  }

  /** Surface a failure that happened outside the store (e.g. listing projects). */
  reportError(err: unknown): void {
    this.fail(err);
  }

  private fail(err: unknown): void {
    if (err instanceof KanzoUnreachableError) {
      // Notify on every failed check (not just the first) so views can show "last checked".
      this.set({ kind: 'unreachable', project: this.project, url: this.baseUrl, checkedAt: Date.now() });
    } else {
      const message = err instanceof KanzoApiError || err instanceof Error ? err.message : String(err);
      this.set({ kind: 'error', project: this.project, message });
    }
  }

  private set(state: BoardState): void {
    this.state = state;
    for (const l of this.listeners) l(state);
  }
}
