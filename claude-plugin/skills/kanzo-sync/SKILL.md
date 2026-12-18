---
name: kanzo-sync
description: Turn on/off syncing of Claude's work to the local Kanzo kanban board (http://localhost:4242). When on, each work prompt becomes a card that goes To do -> Doing (while Claude works) -> Review (turn finished) -> Done (git commit). Use for "/kanzo-sync on|off|status", or when asked to connect Claude's tasks to the Kanzo board.
---

# kanzo-sync

Keeps the Kanzo board in step with what Claude is doing. It is **off by default** and switched per project (git repo).

## Commands (argument = on | off | status)
Run the matching command and show its output:

```
${CLAUDE_PLUGIN_ROOT}/bin/kanzo-sync on [project-slug]   # slug defaults to the repo folder name
${CLAUDE_PLUGIN_ROOT}/bin/kanzo-sync off
${CLAUDE_PLUGIN_ROOT}/bin/kanzo-sync status
```
If `on` reports the project does not exist, show the listed slugs and ask which to use. If Kanzo is not reachable, say so (start it with `kanzo --no-open`).

## How it works once ON
Hooks (in `~/.claude/settings.json`) do the deterministic part and do nothing when sync is off or Kanzo is down:
1. **Prompt submitted**: the open cards (Doing, Review, To do) and the session id are added to your context.
2. **Turn finished (Stop)**: every card this session set to Doing moves to Review.
3. **Plan approved (ExitPlanMode)**: before anything else, Claude turns the plan into To do cards with `kanzo-sync plan --session <id> "<step>" ...` (3 to 8 short titles, in execution order; reuses cards that already exist) and the first one goes to Doing.
4. **`git commit` succeeds**: this session's Review/Doing cards move to Done.

## After a plan is approved
When the context says the plan was just approved, your first action is the `plan` command, before editing anything. Then work through the cards in order: run `start <id>` when you begin each next step. Keep titles short and imperative ("Add release script"), not copies of whole plan paragraphs.

## Your part (when the context says "Kanzo sync is ON")
For each prompt, decide if it asks for work (change code/files, build, fix, research that produces a result) or is just a question/chat.
- **Question/chat**: do nothing with the board.
- **Work**: first look at the card list in the context.
  - If a card clearly matches (same goal, including a follow-up on a card in Review or Doing), run `kanzo-sync start <id> --session <session id>`. This moves it to Doing, also from Review or To do.
  - If none matches, run `kanzo-sync create "<short imperative title>" --session <session id>` (creates it and puts it in Doing).
  - If the prompt covers several cards, start the main one only.
- Never delete cards, never move cards you did not start, and do not touch Done.
- Cards in Doing or Review from earlier sessions are left alone unless the prompt is about them. If one is clearly finished (the work is visibly committed), you may run `kanzo-sync done <id> --session <session id>`.
- When the card you start has images (Kanzo MCP `get_task` lists their file paths; `GET /api/tasks/<id>` returns `images`), open each one with the Read tool before starting the work. Screenshots often carry the requirement.
- Run these commands quietly; do not narrate board updates unless something fails.

## Files
State lives in `~/.claude/kanzo-sync/` (`enabled.json` = repos with sync on, `sessions/` = cards each session started). Set `KANZO_URL` to use a non-default server.
