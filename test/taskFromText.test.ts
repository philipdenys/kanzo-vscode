import { describe, expect, it } from 'vitest';
import { parseTodoLine, taskFromSelection, taskFromTodo } from '../src/editor/taskFromText';

describe('parseTodoLine', () => {
  it.each([
    ['  // TODO: handle errors', 'handle errors'],
    ['# FIXME(ann) retry on 5xx', 'retry on 5xx'],
    ['/* HACK remove later */', 'remove later'],
    [' * XXX check this', 'check this'],
    ['<!-- TODO add alt text -->', 'add alt text'],
    ['-- TODO index this column', 'index this column'],
    ['// TODO', ''],
  ])('reads %j', (line, text) => expect(parseTodoLine(line)).toBe(text));

  it('ignores markers that are not in a comment or are part of a word', () => {
    expect(parseTodoLine('const TODO = 1;')).toBeUndefined();
    expect(parseTodoLine('// TODOS are tracked elsewhere')).toBeUndefined();
    expect(parseTodoLine('print("nothing")')).toBeUndefined();
  });
});

describe('taskFromTodo', () => {
  it('uses the comment text as title and keeps the line and source', () => {
    const t = taskFromTodo('  // TODO: handle errors', 'src/a.ts:12')!;
    expect(t.title).toBe('handle errors');
    expect(t.description).toBe('// TODO: handle errors\n\nSource: src/a.ts:12');
  });
  it('falls back to a located title for an empty TODO', () => {
    expect(taskFromTodo('// TODO', 'a.ts:3')!.title).toBe('TODO at a.ts:3');
  });
  it('returns undefined for a line without a TODO', () => {
    expect(taskFromTodo('let x = 1', 'a.ts:1')).toBeUndefined();
  });
});

describe('taskFromSelection', () => {
  it('single line: title only plus source', () => {
    expect(taskFromSelection('  Fix the login  ', 'a.ts:1')).toEqual({ title: 'Fix the login', description: 'Source: a.ts:1' });
  });
  it('multi line: first line is the title, everything is kept', () => {
    const t = taskFromSelection('\n\nFirst\n  second', 'a.ts:2')!;
    expect(t.title).toBe('First');
    expect(t.description).toBe('First\n  second\n\nSource: a.ts:2');
  });
  it('clips a very long title and keeps the full text', () => {
    const t = taskFromSelection('x'.repeat(300), 'a.ts:1')!;
    expect(t.title).toHaveLength(120);
    expect(t.title.endsWith('…')).toBe(true);
    expect(t.description).toContain('x'.repeat(200));
  });
  it('returns undefined for blank selections', () => {
    expect(taskFromSelection(' \n\t ', 'a.ts:1')).toBeUndefined();
  });
});
