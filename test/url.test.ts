import { describe, expect, it } from 'vitest';
import { DEFAULT_URL, normalizeUrl } from '../src/api/url';

describe('normalizeUrl', () => {
  it('falls back to the default when blank or missing', () => {
    expect(normalizeUrl(undefined)).toBe(DEFAULT_URL);
    expect(normalizeUrl('   ')).toBe(DEFAULT_URL);
  });
  it('keeps full URLs and trims them', () => {
    expect(normalizeUrl(' https://kanzo.example.com ')).toBe('https://kanzo.example.com');
    expect(normalizeUrl('http://localhost:5000')).toBe('http://localhost:5000');
  });
  it('adds http:// to a bare host or host:port', () => {
    expect(normalizeUrl('localhost:4242')).toBe('http://localhost:4242');
    expect(normalizeUrl('192.168.1.5:4242')).toBe('http://192.168.1.5:4242');
  });
});
