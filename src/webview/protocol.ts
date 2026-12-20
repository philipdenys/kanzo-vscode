import { PRIORITY_LABELS, type PriorityLabel, type Status } from '../api/types';

// The server owns the list of statuses (todo/doing/review/done, plus an optional
// backlog) and rejects unknown ones. Here we only accept a short, plain name.
const STATUS_RE = /^[a-z][a-z0-9_-]{0,31}$/;

/** Messages the webview may send. Anything else is dropped by parseWebviewMessage. */
export type WebviewMessage =
  | { type: 'ready' }
  | { type: 'retry' }
  | { type: 'selectProject' }
  | { type: 'openSettings' }
  | { type: 'getSettings' }
  | { type: 'saveSettings'; values: unknown }
  | { type: 'copyCommand'; which: 'install' | 'start' }
  | { type: 'create'; title: string; status: Status }
  | { type: 'update'; id: number; title?: string; description?: string; priority?: PriorityLabel | ''; tags?: string[]; url?: string; human?: boolean; waitsOn?: string[] }
  | { type: 'move'; id: number; status: Status; before?: number }
  | { type: 'comment'; id: number; body: string }
  | { type: 'addImage'; id: number; mime: ImageMime; data: string }
  | { type: 'removeImage'; id: number; imageId: number }
  | { type: 'delete'; id: number }
  | { type: 'openTask'; id: number }
  | { type: 'openLink'; url: string };

export const IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const;
export type ImageMime = (typeof IMAGE_MIMES)[number];
/** Base64 text length cap: about 10 MB of image. */
export const MAX_IMAGE_BASE64 = 14_000_000;

const isId = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;
const isStatus = (v: unknown): v is Status => typeof v === 'string' && STATUS_RE.test(v);
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

/** The webview is a separate (less trusted) context: validate everything. */
export function parseWebviewMessage(raw: unknown): WebviewMessage | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const m = raw as Record<string, unknown>;
  switch (m.type) {
    case 'ready':
    case 'retry':
    case 'selectProject':
    case 'openSettings':
    case 'getSettings':
      return { type: m.type };
    case 'saveSettings':
      return typeof m.values === 'object' && m.values !== null ? { type: 'saveSettings', values: m.values } : undefined;
    case 'copyCommand':
      return m.which === 'install' || m.which === 'start' ? { type: 'copyCommand', which: m.which } : undefined;
    case 'create':
      if (isText(m.title, 500) && m.title.trim() && isStatus(m.status)) {
        return { type: 'create', title: m.title.trim(), status: m.status };
      }
      return undefined;
    case 'update': {
      if (!isId(m.id)) return undefined;
      const out: WebviewMessage = { type: 'update', id: m.id };
      if (m.title !== undefined) {
        if (!isText(m.title, 500) || !m.title.trim()) return undefined;
        out.title = m.title.trim();
      }
      if (m.description !== undefined) {
        if (!isText(m.description, 100_000)) return undefined;
        out.description = m.description;
      }
      if (m.priority !== undefined) {
        if (m.priority !== '' && !PRIORITY_LABELS.includes(m.priority as PriorityLabel)) return undefined;
        out.priority = m.priority as PriorityLabel | '';
      }
      if (m.tags !== undefined) {
        if (!Array.isArray(m.tags) || m.tags.length > 50 || !m.tags.every((t) => isText(t, 60) && t.trim() && !t.includes(','))) return undefined;
        out.tags = m.tags as string[];
      }
      if (m.url !== undefined) {
        if (!isText(m.url, 2000) || (m.url !== '' && !/^https?:\/\//i.test(m.url))) return undefined;
        out.url = m.url;
      }
      if (m.human !== undefined) {
        if (typeof m.human !== 'boolean') return undefined;
        out.human = m.human;
      }
      if (m.waitsOn !== undefined) {
        if (!Array.isArray(m.waitsOn) || m.waitsOn.length > 50 || !m.waitsOn.every((r) => typeof r === 'string' && /^([A-Za-z0-9._-]+#)?\d+$/.test(r))) return undefined;
        out.waitsOn = m.waitsOn as string[];
      }
      return out;
    }
    case 'move':
      if (isId(m.id) && isStatus(m.status) && (m.before === undefined || isId(m.before))) {
        return { type: 'move', id: m.id, status: m.status, before: m.before as number | undefined };
      }
      return undefined;
    case 'comment':
      if (isId(m.id) && isText(m.body, 20_000) && m.body.trim()) {
        return { type: 'comment', id: m.id, body: m.body.trim() };
      }
      return undefined;
    case 'addImage':
      if (isId(m.id) && IMAGE_MIMES.includes(m.mime as ImageMime) && isText(m.data, MAX_IMAGE_BASE64) && /^[A-Za-z0-9+/]+={0,2}$/.test(m.data)) {
        return { type: 'addImage', id: m.id, mime: m.mime as ImageMime, data: m.data };
      }
      return undefined;
    case 'removeImage':
      return isId(m.id) && isId(m.imageId) ? { type: 'removeImage', id: m.id, imageId: m.imageId } : undefined;
    case 'delete':
    case 'openTask':
      return isId(m.id) ? { type: m.type, id: m.id } : undefined;
    case 'openLink':
      return isText(m.url, 2000) && /^(https?|file):\/\//i.test(m.url) ? { type: 'openLink', url: m.url } : undefined;
    default:
      return undefined;
  }
}
