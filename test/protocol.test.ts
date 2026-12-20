import { describe, expect, it } from 'vitest';
import { parseWebviewMessage } from '../src/webview/protocol';

describe('parseWebviewMessage', () => {
  it('accepts valid messages', () => {
    expect(parseWebviewMessage({ type: 'ready' })).toEqual({ type: 'ready' });
    expect(parseWebviewMessage({ type: 'create', title: '  hi ', status: 'todo' })).toEqual({
      type: 'create', title: 'hi', status: 'todo',
    });
    expect(parseWebviewMessage({ type: 'move', id: 3, status: 'done', before: 2 })).toEqual({
      type: 'move', id: 3, status: 'done', before: 2,
    });
    expect(parseWebviewMessage({ type: 'move', id: 3, status: 'backlog' })).toEqual({
      type: 'move', id: 3, status: 'backlog', before: undefined,
    });
    expect(parseWebviewMessage({ type: 'openSettings' })).toEqual({ type: 'openSettings' });
    expect(parseWebviewMessage({ type: 'copyCommand', which: 'start' })).toEqual({ type: 'copyCommand', which: 'start' });
    expect(parseWebviewMessage({ type: 'openLink', url: 'https://a.b/c' })).toEqual({ type: 'openLink', url: 'https://a.b/c' });
    expect(parseWebviewMessage({ type: 'openLink', url: 'file:///a/b.md' })).toEqual({ type: 'openLink', url: 'file:///a/b.md' });
    expect(parseWebviewMessage({ type: 'update', id: 3, title: 'x' })).toEqual({ type: 'update', id: 3, title: 'x' });
  });

  it('accepts only real image types with base64 data', () => {
    expect(parseWebviewMessage({ type: 'addImage', id: 3, mime: 'image/png', data: 'iVBORw0=' })).toEqual({
      type: 'addImage', id: 3, mime: 'image/png', data: 'iVBORw0=',
    });
    for (const bad of [
      { type: 'addImage', id: 3, mime: 'image/svg+xml', data: 'AAAA' },
      { type: 'addImage', id: 3, mime: 'text/html', data: 'AAAA' },
      { type: 'addImage', id: 3, mime: 'image/png', data: 'not base64!' },
      { type: 'addImage', id: 3, mime: 'image/png', data: '' },
      { type: 'addImage', id: 0, mime: 'image/png', data: 'AAAA' },
    ]) {
      expect(parseWebviewMessage(bad)).toBeUndefined();
    }
  });

  it('accepts removing an image only with both ids', () => {
    expect(parseWebviewMessage({ type: 'removeImage', id: 3, imageId: 9 })).toEqual({ type: 'removeImage', id: 3, imageId: 9 });
    for (const bad of [{ type: 'removeImage', id: 3 }, { type: 'removeImage', imageId: 9 }, { type: 'removeImage', id: 3, imageId: '9' }, { type: 'removeImage', id: 3, imageId: 0 }]) {
      expect(parseWebviewMessage(bad)).toBeUndefined();
    }
  });

  it('rejects junk', () => {
    for (const bad of [
      null, 'x', 42, {}, { type: 'nope' },
      { type: 'create', title: '', status: 'todo' },
      { type: 'create', title: 'a', status: 'To Do!' },
      { type: 'create', title: 'a', status: '' },
      { type: 'create', title: 'a', status: 'x'.repeat(40) },
      { type: 'create', title: 'a'.repeat(501), status: 'todo' },
      { type: 'move', id: '3', status: 'todo' },
      { type: 'move', id: 3, status: 'todo', before: -1 },
      { type: 'move', id: 1.5, status: 'todo' },
      { type: 'update', id: 3, title: '   ' },
      { type: 'comment', id: 3, body: '' },
      { type: 'delete' },
      { type: 'openLink', url: 'javascript:alert(1)' },
      { type: 'openLink', url: 'vscode://x' },
      { type: 'openLink' },
      { type: 'copyCommand', which: 'rm -rf /' },
      { type: 'copyCommand' },
    ]) {
      expect(parseWebviewMessage(bad)).toBeUndefined();
    }
  });

  it('accepts the card detail fields on update', () => {
    expect(parseWebviewMessage({ type: 'update', id: 3, tags: ['a', 'b'], url: 'https://x.y/1', human: true, waitsOn: ['4', 'api#5'] })).toEqual({
      type: 'update', id: 3, tags: ['a', 'b'], url: 'https://x.y/1', human: true, waitsOn: ['4', 'api#5'],
    });
    expect(parseWebviewMessage({ type: 'update', id: 3, tags: [], url: '', waitsOn: [] })).toMatchObject({ tags: [], url: '', waitsOn: [] });
  });

  it('rejects bad detail fields', () => {
    for (const bad of [
      { type: 'update', id: 3, tags: 'a,b' },
      { type: 'update', id: 3, tags: ['a,b'] },
      { type: 'update', id: 3, tags: [' '] },
      { type: 'update', id: 3, url: 'javascript:alert(1)' },
      { type: 'update', id: 3, human: 'yes' },
      { type: 'update', id: 3, waitsOn: [4] },
      { type: 'update', id: 3, waitsOn: ['x'] },
    ]) {
      expect(parseWebviewMessage(bad)).toBeUndefined();
    }
  });
});
