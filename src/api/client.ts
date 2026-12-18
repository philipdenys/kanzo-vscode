import type {
  AddCommentBody,
  BoardResponse,
  ChangesResponse,
  Comment,
  CreateProjectBody,
  CreateTaskBody,
  MoveTaskBody,
  Project,
  SavedImage,
  ProjectsResponse,
  Task,
  TaskDetailResponse,
  TaskImage,
  UpdateTaskBody,
} from './types';

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** Server answered with a non-2xx status. */
export class KanzoApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'KanzoApiError';
  }
}

/** Server could not be reached (not running, wrong URL, timeout). */
export class KanzoUnreachableError extends Error {
  constructor(
    public readonly baseUrl: string,
    cause?: unknown,
  ) {
    super(`Cannot reach Kanzo at ${baseUrl}`);
    this.name = 'KanzoUnreachableError';
    this.cause = cause;
  }
}

export interface ClientOptions {
  fetch?: FetchLike;
  timeoutMs?: number;
}

export class KanzoClient {
  private baseUrl: string;
  private readonly fetchFn: FetchLike;
  private readonly timeoutMs: number;

  constructor(baseUrl: string, options: ClientOptions = {}) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.fetchFn = options.fetch ?? ((url, init) => fetch(url, init));
    this.timeoutMs = options.timeoutMs ?? 5000;
  }

  /** Point the client at another server; later requests use it. */
  setBaseUrl(baseUrl: string): void {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async listProjects(): Promise<Project[]> {
    return (await this.request<ProjectsResponse>('GET', '/api/projects')).projects;
  }

  createProject(body: CreateProjectBody): Promise<Project> {
    return this.request('POST', '/api/projects', body);
  }

  getBoard(project: string): Promise<BoardResponse> {
    return this.request('GET', `/api/board?project=${encodeURIComponent(project)}`);
  }

  getChanges(): Promise<ChangesResponse> {
    return this.request('GET', '/api/changes');
  }

  /** Ids of the tasks in a project that wait on an unfinished task (the board has no such field). */
  async getWaitingIds(project: string): Promise<number[]> {
    const q = encodeURIComponent('is:waiting');
    const board = await this.request<BoardResponse>('GET', `/api/board?project=${encodeURIComponent(project)}&q=${q}`);
    return board.tasks.map((t) => t.id);
  }

  /** Escalated tasks of every project. */
  async getEscalated(): Promise<Task[]> {
    return this.request<Task[]>('GET', `/api/search?q=${encodeURIComponent('is:escalated')}`);
  }

  getTask(id: number): Promise<TaskDetailResponse> {
    return this.request('GET', `/api/tasks/${id}`);
  }

  createTask(body: CreateTaskBody): Promise<Task> {
    return this.request('POST', '/api/tasks', body);
  }

  updateTask(id: number, body: UpdateTaskBody): Promise<Task> {
    return this.request('PATCH', `/api/tasks/${id}`, body);
  }

  /** `before` = id of the task to land in front of; omit to append to the column. */
  moveTask(id: number, body: MoveTaskBody): Promise<Task> {
    return this.request('POST', `/api/tasks/${id}/move`, body);
  }

  deleteTask(id: number): Promise<Task> {
    return this.request('DELETE', `/api/tasks/${id}`);
  }

  addComment(taskId: number, body: AddCommentBody): Promise<Comment> {
    return this.request('POST', `/api/tasks/${taskId}/comments`, body);
  }

  /** Step 1 of attaching an image: the server stores the raw bytes and names the file. */
  saveImage(bytes: Uint8Array, mime: string): Promise<SavedImage> {
    return this.request('POST', '/api/images', bytes, mime);
  }

  /** Step 2: attach a saved file to a task. */
  attachImage(taskId: number, file: string): Promise<TaskImage> {
    return this.request('POST', `/api/tasks/${taskId}/images`, { file });
  }

  deleteImage(imageId: number): Promise<TaskImage> {
    return this.request('DELETE', `/api/images/${imageId}`);
  }

  private async request<T>(method: string, path: string, body?: unknown, rawMime?: string): Promise<T> {
    const url = this.baseUrl + path;
    let res: Response;
    try {
      res = await this.fetchFn(url, {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': rawMime ?? 'application/json' },
        body: body === undefined ? undefined : rawMime ? new Blob([body as Uint8Array<ArrayBuffer>]) : JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      throw new KanzoUnreachableError(this.baseUrl, err);
    }

    const text = await res.text();
    if (!res.ok) {
      throw new KanzoApiError(res.status, errorMessage(text) || `HTTP ${res.status}`);
    }
    return (text ? JSON.parse(text) : undefined) as T;
  }
}

/** Errors are JSON `{error}` or plain text (e.g. deserialize failures). */
function errorMessage(text: string): string {
  try {
    const parsed = JSON.parse(text) as { error?: unknown };
    if (typeof parsed.error === 'string') return parsed.error;
  } catch {
    // not JSON
  }
  return text.trim();
}
