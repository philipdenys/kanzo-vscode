import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const { linkify } = createRequire(import.meta.url)('../media/linkify.js') as {
  linkify: (s: string) => { text: string; url?: string }[];
};

describe('linkify', () => {
  it('returns plain text untouched', () => {
    expect(linkify('hello world')).toEqual([{ text: 'hello world' }]);
    expect(linkify('')).toEqual([]);
  });

  it('turns markdown links into labelled links', () => {
    expect(linkify('Written to [inventory.md](file:///Users/a/b.md), not committed.')).toEqual([
      { text: 'Written to ' },
      { text: 'inventory.md', url: 'file:///Users/a/b.md' },
      { text: ', not committed.' },
    ]);
  });

  it('links bare URLs without trailing punctuation', () => {
    expect(linkify('see https://example.com/a?b=1, ok')).toEqual([
      { text: 'see ' },
      { text: 'https://example.com/a?b=1', url: 'https://example.com/a?b=1' },
      { text: ', ok' },
    ]);
    expect(linkify('(https://example.com)')).toEqual([
      { text: '(' },
      { text: 'https://example.com', url: 'https://example.com' },
      { text: ')' },
    ]);
  });

  it('does not link other schemes', () => {
    expect(linkify('[x](javascript:alert(1)) and vscode://foo')).toEqual([
      { text: '[x](javascript:alert(1)) and vscode://foo' },
    ]);
  });
});
