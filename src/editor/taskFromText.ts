export interface NewTask {
  title: string;
  description: string;
}

const MAX_TITLE = 120;
const MAX_DESCRIPTION = 4000;

// A TODO-style marker that sits inside a comment: `// TODO`, `# FIXME(ann):`, `/* HACK`, ` * XXX`, `<!-- TODO`.
const TODO_RE = /(?:\/\/|#|--|\/\*+|\*|<!--|;|%)\s*(?:TODO|FIXME|HACK|XXX)\b(?:\([^)]*\))?\s*:?\s*(.*)$/;

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** Text of a TODO/FIXME/HACK/XXX comment on this line, or undefined. May be empty ("// TODO"). */
export function parseTodoLine(line: string): string | undefined {
  const m = TODO_RE.exec(line);
  if (!m) return undefined;
  return m[1].replace(/\s*(?:\*\/|-->)\s*$/, '').replace(/\s+/g, ' ').trim();
}

/** `src/a.ts:12`, or just the file name when it lives outside the workspace. */
export function sourceRef(path: string, line: number): string {
  return `${path}:${line}`;
}

/** First non-empty line becomes the title; the rest (and any clipped text) goes to the description. */
export function taskFromSelection(selected: string, ref: string): NewTask | undefined {
  const lines = selected.split(/\r?\n/).map((l) => l.trim());
  const first = lines.find((l) => l.length > 0);
  if (!first) return undefined;
  const title = clip(first.replace(/\s+/g, ' '), MAX_TITLE);
  const body = selected.trim();
  const showBody = body !== title;
  const description = [showBody ? clip(body, MAX_DESCRIPTION) : '', `Source: ${ref}`].filter(Boolean).join('\n\n');
  return { title, description };
}

/** A TODO comment becomes a task: the comment text is the title, the full line is kept for context. */
export function taskFromTodo(line: string, ref: string): NewTask | undefined {
  const text = parseTodoLine(line);
  if (text === undefined) return undefined;
  const title = clip(text || `TODO at ${ref}`, MAX_TITLE);
  return { title, description: `${line.trim()}\n\nSource: ${ref}` };
}
