import { describe, expect, it } from 'vitest';
import { validateSettings } from '../src/settings';

const good = { url: 'http://localhost:4242', defaultProject: 'api', pollIntervalMs: 2000, todoCodeLens: true, notifyEscalations: true, showTodoBadge: true };

describe('validateSettings', () => {
  it('accepts good values and trims text', () => {
    expect(validateSettings({ ...good, url: ' localhost:4242 ', defaultProject: ' api ' })).toEqual({
      ok: true, value: { ...good, url: 'localhost:4242' },
    });
  });
  it('accepts a blank url and project (they mean "use the default")', () => {
    expect(validateSettings({ ...good, url: '', defaultProject: '' }).ok).toBe(true);
  });
  it.each([
    [{ ...good, url: 'ftp://x' }],
    [{ ...good, url: 'http://' }],
    [{ ...good, url: 5 }],
    [{ ...good, defaultProject: 'has space' }],
    [{ ...good, pollIntervalMs: 100 }],
    [{ ...good, pollIntervalMs: 1000.5 }],
    [{ ...good, pollIntervalMs: '2000' }],
    [{ ...good, pollIntervalMs: 700_000 }],
    [{ ...good, todoCodeLens: 'yes' }],
    [{ ...good, notifyEscalations: 'yes' }],
    [{ ...good, showTodoBadge: 'yes' }],
    [null],
    ['x'],
  ])('rejects %j', (bad) => {
    expect(validateSettings(bad).ok).toBe(false);
  });
});
