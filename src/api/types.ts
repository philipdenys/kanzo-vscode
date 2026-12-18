// Types derived from live responses of Kanzo v0.4.3 (http://localhost:4242).
// Unknown request fields are silently ignored by the server; missing required
// fields give 400 "Failed to deserialize the JSON body ... missing field `x`".

/**
 * Column name. Kanzo's statuses are todo, doing, review, done, plus an optional
 * 'backlog' (before todo) when switched on in Kanzo's settings. The board's
 * `statuses` list is the source of truth, so this is not a closed union.
 */
export type Status = string;

export interface Project {
  id: number;
  slug: string;
  name: string;
  repos: string[];
  repo_urls: string[];
  color: string | null;
  created_at: string;
  /** Only present in GET /api/projects and the board's `projects` list. */
  open?: number;
  total?: number;
}

export interface Task {
  id: number;
  /** Project slug (not the numeric id). */
  project: string;
  title: string;
  description: string;
  tags: string[];
  url: string;
  human: boolean;
  /** Only present (true) while an agent is asking the user to look. Cleared by the task's next move. */
  escalated?: boolean;
  /** READ as a number: 0 is P0 (highest) up to 3 for P3. Absent or null when unset. */
  priority?: number | null;
  status: Status;
  /** Ordering within a column (REAL). Computed by the server. */
  position: number;
  created_at: string;
  updated_at: string;
  /** Comment count. */
  comments: number;
}

export interface Comment {
  id: number;
  task_id: number;
  author: string;
  body: string;
  created_at: string;
}

/** GET /api/board?project=<slug> */
export interface BoardResponse {
  /** Change counter, e.g. "72-114472296". Compare for cheap change detection. */
  changes: string;
  done_hidden: number;
  events_kept: number;
  hidden_properties: string[];
  projects: Project[];
  statuses: Status[];
  tasks: Task[];
  version: string;
}

/** GET /api/projects */
export interface ProjectsResponse {
  changes: string;
  projects: Project[];
}

/** An image attached to a task (served at <server>/images/<file>). */
export interface TaskImage {
  id: number;
  task_id: number;
  comment_id: number | null;
  file: string;
}

/** POST /api/images: the saved file name and its path on the server's machine. */
export interface SavedImage {
  file: string;
  path: string;
}

/** GET /api/tasks/{id} */
export interface TaskDetailResponse {
  blocks: unknown[];
  comments: Comment[];
  images: TaskImage[];
  task: Task;
  waits_on: unknown[];
}

/** GET /api/changes */
export interface ChangesResponse {
  changes: string;
  guests: unknown;
  joined: unknown;
}

export type EventKind =
  | 'task.created'
  | 'task.updated'
  | 'task.moved'
  | 'comment.added'
  | (string & {});

export interface KanzoEvent {
  id: number;
  at: string;
  kind: EventKind;
  /** "<project-slug>#<task-id>" */
  task: string;
  project: string;
  from?: Status;
  to?: Status;
  author?: string;
}

/** GET /api/events?since=<last> (plain JSON poll, NOT SSE; returns immediately). */
export interface EventsResponse {
  events: KanzoEvent[];
  /** Cursor to pass as `since` next time, e.g. "70.b3445c70b5889e99". */
  last: string;
}

// ---- Requests ----

/** POST /api/projects: `slug` is required (name alone gives 400). */
export interface CreateProjectBody {
  slug: string;
  name: string;
}

/** The server WRITES priority as a label (a number is rejected with 422). "" clears it. */
export type PriorityLabel = 'P0' | 'P1' | 'P2' | 'P3';
export const PRIORITY_LABELS: readonly PriorityLabel[] = ['P0', 'P1', 'P2', 'P3'];

/** POST /api/tasks: `project` is the slug, required. */
export interface CreateTaskBody {
  project: string;
  title: string;
  description?: string;
  tags?: string[];
  priority?: PriorityLabel;
}

/** PATCH /api/tasks/{id}: partial; `position` is ignored here. */
export type UpdateTaskBody = Partial<Pick<Task, 'title' | 'description' | 'url' | 'human'>> & {
  priority?: PriorityLabel | '';
  /** Written as one comma-separated string ("a, b"); read back as an array. "" clears. */
  tags?: string;
  /** Task refs as one string ("12, other#7"); "" clears. Ids the server does not know are dropped silently. */
  waits_on?: string;
};

/**
 * POST /api/tasks/{id}/move.
 * `position`, `after`, `index`, `before_id` are ignored. `before: <taskId>`
 * places the task just before that task; omit it to append to the column.
 * The server computes `position`, so the client needs no midpoint math.
 */
export interface MoveTaskBody {
  status: Status;
  before?: number;
}

/** POST /api/tasks/{id}/comments: author defaults to "me" when omitted. */
export interface AddCommentBody {
  body: string;
  author?: string;
}
