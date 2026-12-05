// A tiny in-memory imitation of the Kanzo API with invented demo data, used to take
// README screenshots without touching a real board.
// Usage: node scripts/screenshots/demo-server.mjs [port]   (default 4999)
import { createServer } from 'node:http';

export const PROJECT = 'kanzo-demo';
const STATUSES = ['backlog', 'todo', 'doing', 'review', 'done'];
const now = '2026-12-01T09:00:00Z';

let counter = 1;
let nextId = 100;
const bump = () => `${++counter}-${counter * 7919}`;

const seed = [
  ['backlog', 'Dark mode for the settings page'],
  ['backlog', 'Export orders as CSV'],
  ['todo', 'Add password reset email'],
  ['todo', 'Write rate limiting tests for the API'],
  ['todo', 'Update the onboarding checklist'],
  ['doing', 'Build the invoice PDF export', 'Generate a PDF for each invoice with the company logo, line items and totals.\n\nStill to do: page breaks for long invoices and the footer totals.'],
  ['doing', 'Migrate sessions to Redis'],
  ['review', 'Fix the timezone bug in reports'],
  ['review', 'Cache product search results'],
  ['done', 'Set up the CI pipeline'],
  ['done', 'Add a health check endpoint'],
  ['done', 'Upgrade to Node 22'],
];
const tasks = seed.map(([status, title, description = ''], i) => ({
  id: i + 1, project: PROJECT, title, description, tags: [], url: '', human: false,
  status, position: i + 1, created_at: now, updated_at: now,
}));
const comments = [
  { id: 1, task_id: 6, author: 'me', body: 'Layout is done, working on the footer totals now.', created_at: '2026-12-02T10:15:00Z' },
  { id: 2, task_id: 6, author: 'me', body: 'Page margins follow https://example.com/pdf-spec', created_at: '2026-12-02T14:40:00Z' },
];

const withCount = (t) => ({ ...t, comments: comments.filter((c) => c.task_id === t.id).length });
const project = () => ({
  id: 1, slug: PROJECT, name: PROJECT, repos: [], repo_urls: [], color: null, created_at: now,
  open: tasks.filter((t) => t.status !== 'done').length, total: tasks.length,
});

function move(task, status, before) {
  const column = tasks.filter((t) => t.status === status && t.id !== task.id).sort((a, b) => a.position - b.position);
  const anchor = column.find((t) => t.id === before);
  task.position = anchor ? anchor.position - 0.5 : (column.at(-1)?.position ?? 0) + 1;
  task.status = status;
  task.updated_at = new Date().toISOString();
}

async function readJson(req) {
  let text = '';
  for await (const chunk of req) text += chunk;
  return text ? JSON.parse(text) : {};
}

export function createDemoServer() {
  return createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const send = (code, body) => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    try {
      const path = url.pathname;
      const m = /^\/api\/tasks\/(\d+)(?:\/(move|comments))?$/.exec(path);
      const task = m ? tasks.find((t) => t.id === Number(m[1])) : undefined;

      if (req.method === 'GET' && path === '/api/projects') return send(200, { changes: String(counter), projects: [project()] });
      if (req.method === 'GET' && path === '/api/changes') return send(200, { changes: String(counter), guests: null, joined: null });
      if (req.method === 'GET' && path === '/api/board') {
        return send(200, {
          changes: String(counter), done_hidden: 0, events_kept: 0, hidden_properties: [],
          projects: [project()], statuses: STATUSES, tasks: tasks.map(withCount), version: '0.4.3',
        });
      }
      if (req.method === 'POST' && path === '/api/tasks') {
        const body = await readJson(req);
        const t = { id: nextId++, project: PROJECT, title: String(body.title ?? ''), description: String(body.description ?? ''),
          tags: [], url: '', human: false, status: 'todo', position: 0, created_at: now, updated_at: now };
        move(t, 'todo');
        tasks.push(t);
        bump();
        return send(200, withCount(t));
      }
      if (m && !task) return send(404, { error: 'task not found' });
      if (m && req.method === 'GET' && !m[2]) {
        return send(200, { blocks: [], comments: comments.filter((c) => c.task_id === task.id), images: [], task: withCount(task), waits_on: [] });
      }
      if (m && req.method === 'PATCH' && !m[2]) {
        Object.assign(task, await readJson(req));
        bump();
        return send(200, withCount(task));
      }
      if (m && req.method === 'POST' && m[2] === 'move') {
        const body = await readJson(req);
        move(task, body.status, body.before);
        bump();
        return send(200, withCount(task));
      }
      if (m && req.method === 'POST' && m[2] === 'comments') {
        const body = await readJson(req);
        const c = { id: comments.length + 1, task_id: task.id, author: body.author ?? 'me', body: String(body.body ?? ''), created_at: new Date().toISOString() };
        comments.push(c);
        bump();
        return send(200, c);
      }
      if (m && req.method === 'DELETE' && !m[2]) {
        tasks.splice(tasks.indexOf(task), 1);
        bump();
        return send(200, task);
      }
      return send(404, { error: 'not found' });
    } catch (err) {
      return send(400, { error: String(err) });
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.argv[2] ?? 4999);
  createDemoServer().listen(port, '127.0.0.1', () => console.log(`demo Kanzo on http://127.0.0.1:${port}`));
}
