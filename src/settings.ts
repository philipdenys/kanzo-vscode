import { normalizeUrl } from './api/url';

/** The settings the board's settings page edits (all under the `kanzo.` prefix). */
export interface KanzoSettings {
  url: string;
  defaultProject: string;
  pollIntervalMs: number;
  todoCodeLens: boolean;
  notifyEscalations: boolean;
  showTodoBadge: boolean;
}

export const MIN_POLL_MS = 500;
export const MAX_POLL_MS = 600_000;

export type SettingsResult = { ok: true; value: KanzoSettings } | { ok: false; error: string };

/** The webview is a separate (less trusted) context: check every value before it reaches the user's settings. */
export function validateSettings(raw: unknown): SettingsResult {
  if (typeof raw !== 'object' || raw === null) return { ok: false, error: 'No settings were sent' };
  const m = raw as Record<string, unknown>;

  if (typeof m.url !== 'string' || m.url.length > 500) return { ok: false, error: 'Server URL must be text' };
  const url = m.url.trim();
  if (url) {
    try {
      const parsed = new URL(normalizeUrl(url));
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('scheme');
    } catch {
      return { ok: false, error: 'Server URL must be an http or https address, like http://localhost:4242' };
    }
  }

  if (typeof m.defaultProject !== 'string' || !/^[A-Za-z0-9._-]{0,64}$/.test(m.defaultProject.trim())) {
    return { ok: false, error: 'Default project must be a project slug (letters, digits, dot, dash, underscore)' };
  }

  const poll = m.pollIntervalMs;
  if (typeof poll !== 'number' || !Number.isInteger(poll) || poll < MIN_POLL_MS || poll > MAX_POLL_MS) {
    return { ok: false, error: `Check interval must be a whole number from ${MIN_POLL_MS} to ${MAX_POLL_MS} ms` };
  }

  if (typeof m.todoCodeLens !== 'boolean') return { ok: false, error: 'TODO link must be on or off' };

  if (typeof m.notifyEscalations !== 'boolean') return { ok: false, error: 'Escalation notices must be on or off' };

  if (typeof m.showTodoBadge !== 'boolean') return { ok: false, error: 'The To do badge must be on or off' };

  return {
    ok: true,
    value: { url, defaultProject: m.defaultProject.trim(), pollIntervalMs: poll, todoCodeLens: m.todoCodeLens, notifyEscalations: m.notifyEscalations, showTodoBadge: m.showTodoBadge },
  };
}
