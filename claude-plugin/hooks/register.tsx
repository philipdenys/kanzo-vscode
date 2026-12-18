import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Band, Card } from '../types'

const URL = 'http://localhost:4242'
const band = atom({ plugin: 'kanzo', key: 'band' } as const, null as Band)

/** The Kanzo project for this folder: kanzo-sync's choice for it or a parent, else the folder name. */
async function projectFor($: any, cwd: string): Promise<string> {
  try {
    const home = await $.env.get('HOME')
    const { text } = await $.fs.read(`${home}/.claude/kanzo-sync/enabled.json`)
    const enabled = JSON.parse(text) as Record<string, string>
    for (let p = cwd; ; p = p.slice(0, p.lastIndexOf('/')) || '/') {
      const hit = enabled[p]
      if (hit) return hit
      if (p === '/') break
    }
  } catch {
    // no sync file: fall back to the folder name
  }
  return cwd.split('/').filter(Boolean).pop() ?? ''
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const project = await projectFor($, e.cwd)

    const poll = async () => {
      try {
        const res = await $.http.fetch(`${URL}/api/board?project=${encodeURIComponent(project)}`, { timeoutMs: 2000 })
        if (!res.ok) throw new Error(String(res.status))
        const tasks = JSON.parse(res.text).tasks as Array<Card & { position: number }>
        const cards = tasks
          .filter(t => ['doing', 'review', 'todo'].includes(t.status))
          .sort((a, b) => a.position - b.position)
          .map(({ id, status, title }) => ({ id, status, title }))
        await update($, band, () => ({ project, cards }))
      } catch {
        await update($, band, () => null) // Kanzo is not running: show nothing
      }
    }

    await poll()
    $.clock.every(3000, poll)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const state = await read($, band)
    if (e.props.hasSurvey || !state || state.cards.length === 0) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const count = (s: string) => state.cards.filter(c => c.status === s).length
    const doing = state.cards.filter(c => c.status === 'doing')

    return (
      <Box gap="sm">
        <Text dimColor>Kanzo {state.project}:</Text>
        {doing.slice(0, 2).map(c => (
          <Text key={String(c.id)}>▶ #{c.id} {c.title.slice(0, 40)}</Text>
        ))}
        <Text dimColor>
          {doing.length > 2 ? `+${doing.length - 2} doing · ` : ''}
          {count('review')} review · {count('todo')} to do
        </Text>
      </Box>
    )
  })
}
