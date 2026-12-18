import { describe, expect, it } from 'vitest';
import { slugify, uniqueSlug } from '../src/projects';

describe('slugify', () => {
  it('lowercases and joins words with dashes', () => {
    expect(slugify('My API Server')).toBe('my-api-server');
    expect(slugify('  kanzo_vscode!  ')).toBe('kanzo-vscode');
  });
  it('drops accents and symbols', () => {
    expect(slugify('Café Ünï')).toBe('cafe-uni');
    expect(slugify('***')).toBe('');
  });
  it('caps the length without a trailing dash', () => {
    const s = slugify('a'.repeat(39) + ' b' + 'c'.repeat(20));
    expect(s.length).toBeLessThanOrEqual(40);
    expect(s.endsWith('-')).toBe(false);
  });
});

describe('uniqueSlug', () => {
  it('keeps a free slug and numbers a taken one', () => {
    expect(uniqueSlug('api', ['web'])).toBe('api');
    expect(uniqueSlug('api', ['api'])).toBe('api-2');
    expect(uniqueSlug('api', ['api', 'api-2'])).toBe('api-3');
  });
});
