import { describe, expect, it, vi } from 'vitest';
import { KanzoClient, KanzoUnreachableError } from '../src/api/client';
import { BoardStore, type BoardState } from '../src/store/boardStore';

const board = (changes: string) => ({
  changes, done_hidden: 0, events_kept: 0, hidden_properties: [], projects: [],
  statuses: ['todo', 'doing', 'review', 'done'], tasks: [], version: '0',
});

function fakeClient(overrides: Record<string, unknown> = {}) {
  return {
    getBoard: vi.fn().mockResolvedValue(board('1')),
    getChanges: vi.fn().mockResolvedValue({ changes: '1' }),
    getWaitingIds: vi.fn().mockResolvedValue([]),
    createTask: vi.fn().mockResolvedValue({ id: 9 }),
    moveTask: vi.fn().mockResolvedValue({}),
    ...overrides,
  } as unknown as KanzoClient & Record<string, ReturnType<typeof vi.fn>>;
}

describe('BoardStore', () => {
  it('goes loading -> ready on setProject', async () => {
    const client = fakeClient();
    const store = new BoardStore(client, 'http://x');
    const kinds: string[] = [];
    store.subscribe((s) => kinds.push(s.kind));
    await store.setProject('p');
    expect(kinds).toEqual(['idle', 'loading', 'ready']);
  });

  it('shows the unreachable state, then recovers on the next refresh', async () => {
    const getBoard = vi.fn()
      .mockRejectedValueOnce(new KanzoUnreachableError('http://x'))
      .mockResolvedValue(board('2'));
    const store = new BoardStore(fakeClient({ getBoard }), 'http://localhost:4242');
    await store.setProject('p');
    expect(store.getState()).toMatchObject({ kind: 'unreachable', url: 'http://localhost:4242' });
    await store.refresh();
    expect(store.getState().kind).toBe('ready');
  });

  it('shows the error state for non-network failures', async () => {
    const getBoard = vi.fn().mockRejectedValue(new Error('boom'));
    const store = new BoardStore(fakeClient({ getBoard }), 'http://x');
    await store.setProject('p');
    expect(store.getState()).toMatchObject({ kind: 'error', message: 'boom' });
  });

  it('refetches only when the change counter moves', async () => {
    vi.useFakeTimers();
    const getChanges = vi.fn().mockResolvedValue({ changes: '1' });
    const client = fakeClient({ getChanges });
    const store = new BoardStore(client, 'http://x');
    await store.setProject('p'); // board changes "1"
    store.startPolling(1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(client.getBoard).toHaveBeenCalledTimes(1); // unchanged -> no refetch
    getChanges.mockResolvedValue({ changes: '2' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(client.getBoard).toHaveBeenCalledTimes(2);
    store.dispose();
    vi.useRealTimers();
  });

  it('creating in a non-todo column creates then moves', async () => {
    const client = fakeClient();
    const store = new BoardStore(client, 'http://x');
    await store.setProject('p');
    await store.createTask('t', 'doing');
    expect(client.createTask).toHaveBeenCalledWith({ project: 'p', title: 't' });
    expect(client.moveTask).toHaveBeenCalledWith(9, { status: 'doing' });
  });

  it('ignores a stale response after switching project', async () => {
    let resolveA!: (v: unknown) => void;
    const getBoard = vi.fn((slug: string) =>
      slug === 'a' ? new Promise((r) => (resolveA = r)) : Promise.resolve(board('b')));
    const store = new BoardStore(fakeClient({ getBoard }), 'http://x');
    const states: BoardState[] = [];
    store.subscribe((s) => states.push(s));
    const first = store.setProject('a');
    await store.setProject('b');
    resolveA(board('a'));
    await first;
    expect(store.getState()).toMatchObject({ kind: 'ready', project: 'b' });
  });

  it('calls the idle handler on each tick while no project is selected, then stops', async () => {
    vi.useFakeTimers();
    const store = new BoardStore(fakeClient(), 'http://x');
    const idle = vi.fn();
    store.setIdleHandler(idle);
    store.startPolling(1000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(idle).toHaveBeenCalledTimes(3);
    await store.setProject('p');
    await vi.advanceTimersByTimeAsync(3000);
    expect(idle).toHaveBeenCalledTimes(3); // a project is set: normal polling takes over
    store.dispose();
    vi.useRealTimers();
  });

  it('refreshes the unreachable state on every failed check', async () => {
    const getBoard = vi.fn().mockRejectedValue(new KanzoUnreachableError('http://x'));
    const store = new BoardStore(fakeClient({ getBoard }), 'http://x');
    const seen: number[] = [];
    store.subscribe((s) => { if (s.kind === 'unreachable') seen.push(s.checkedAt); });
    await store.setProject('p');
    await store.refresh();
    expect(seen).toHaveLength(2);
  });

  it('passes a description to createTask and returns the new task', async () => {
    const client = fakeClient();
    const store = new BoardStore(client, 'http://x');
    await store.setProject('p');
    const task = await store.createTask('t', 'todo', 'details');
    expect(client.createTask).toHaveBeenCalledWith({ project: 'p', title: 't', description: 'details' });
    expect(task).toMatchObject({ id: 9 });
  });

  it('omits an empty description', async () => {
    const client = fakeClient();
    const store = new BoardStore(client, 'http://x');
    await store.setProject('p');
    await store.createTask('t');
    expect(client.createTask).toHaveBeenCalledWith({ project: 'p', title: 't' });
  });

  it('setServer repoints the client and drops the project', async () => {
    const setBaseUrl = vi.fn();
    const client = fakeClient({ setBaseUrl });
    const store = new BoardStore(client, 'http://old');
    await store.setProject('p');
    store.setServer('http://new');
    expect(setBaseUrl).toHaveBeenCalledWith('http://new');
    expect(store.getProject()).toBeUndefined();
    expect(store.getState().kind).toBe('idle');
    await store.setProject('p');
    expect(store.getState()).toMatchObject({ kind: 'ready', url: 'http://new' });
  });

  it('keeps the ids of waiting tasks in the ready state', async () => {
    const store = new BoardStore(fakeClient({ getWaitingIds: vi.fn().mockResolvedValue([4, 7]) }), 'http://x');
    await store.setProject('a');
    expect(store.getState()).toMatchObject({ kind: 'ready', waiting: [4, 7] });
  });

  it('still shows the board when the waiting list cannot be read', async () => {
    const store = new BoardStore(fakeClient({ getWaitingIds: vi.fn().mockRejectedValue(new Error('400')) }), 'http://x');
    await store.setProject('a');
    expect(store.getState()).toMatchObject({ kind: 'ready', waiting: [] });
  });
});
