import { describe, expect, it, vi } from 'vitest';
import { KanzoApiError, KanzoClient, KanzoUnreachableError, type FetchLike } from '../src/api/client';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function client(fetchFn: FetchLike, base = 'http://localhost:4242/') {
  return new KanzoClient(base, { fetch: fetchFn });
}

describe('KanzoClient', () => {
  it('deletes an image by its own id', async () => {
    const f = vi.fn<FetchLike>().mockResolvedValue(json({ id: 9, task_id: 3, comment_id: null, file: 'a.png' }));
    await client(f).deleteImage(9);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('http://localhost:4242/api/images/9');
    expect(init?.method).toBe('DELETE');
  });

  it('saves image bytes raw, then attaches the saved file to the task', async () => {
    const f = vi
      .fn<FetchLike>()
      .mockResolvedValueOnce(json({ file: 'abc.png', path: '/x/abc.png' }))
      .mockResolvedValueOnce(json({ id: 1, task_id: 7, comment_id: null, file: 'abc.png' }));
    const c = client(f);
    const saved = await c.saveImage(new Uint8Array([1, 2, 3]), 'image/png');
    await c.attachImage(7, saved.file);
    const [saveUrl, saveInit] = f.mock.calls[0];
    expect(saveUrl).toBe('http://localhost:4242/api/images');
    expect((saveInit?.headers as Record<string, string>)['Content-Type']).toBe('image/png');
    const [attachUrl, attachInit] = f.mock.calls[1];
    expect(attachUrl).toBe('http://localhost:4242/api/tasks/7/images');
    expect(attachInit?.body).toBe(JSON.stringify({ file: 'abc.png' }));
  });

  it('lists projects and strips the trailing slash from the base URL', async () => {
    const f = vi.fn<FetchLike>().mockResolvedValue(json({ changes: '1', projects: [{ id: 1, slug: 'a' }] }));
    const projects = await client(f).listProjects();
    expect(projects).toEqual([{ id: 1, slug: 'a' }]);
    expect(f.mock.calls[0][0]).toBe('http://localhost:4242/api/projects');
  });

  it('encodes the project slug when fetching the board', async () => {
    const f = vi.fn<FetchLike>().mockResolvedValue(json({ tasks: [] }));
    await client(f).getBoard('my project');
    expect(f.mock.calls[0][0]).toBe('http://localhost:4242/api/board?project=my%20project');
  });

  it('creates a task with the project slug', async () => {
    const f = vi.fn<FetchLike>().mockResolvedValue(json({ id: 5 }));
    await client(f).createTask({ project: 'p', title: 't' });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('http://localhost:4242/api/tasks');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ project: 'p', title: 't' });
  });

  it('moves with status and before', async () => {
    const f = vi.fn<FetchLike>().mockResolvedValue(json({ id: 5 }));
    await client(f).moveTask(5, { status: 'doing', before: 3 });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('http://localhost:4242/api/tasks/5/move');
    expect(JSON.parse(String(init?.body))).toEqual({ status: 'doing', before: 3 });
  });

  it('maps JSON error bodies to KanzoApiError', async () => {
    const f = vi.fn<FetchLike>().mockResolvedValue(json({ error: 'no project "x"' }, 404));
    await expect(client(f).getBoard('x')).rejects.toMatchObject({ status: 404, message: 'no project "x"' });
  });

  it('maps plain-text error bodies to KanzoApiError', async () => {
    const f = vi.fn<FetchLike>().mockResolvedValue(new Response('missing field `slug`', { status: 400 }));
    const err = await client(f).listProjects().catch((e) => e);
    expect(err).toBeInstanceOf(KanzoApiError);
    expect(err.message).toBe('missing field `slug`');
  });

  it('maps network failures to KanzoUnreachableError', async () => {
    const f = vi.fn<FetchLike>().mockRejectedValue(new TypeError('fetch failed'));
    await expect(client(f).listProjects()).rejects.toBeInstanceOf(KanzoUnreachableError);
  });
});
