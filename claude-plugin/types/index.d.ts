export type Card = { id: number; status: string; title: string };
export type Band = { project: string; cards: Card[] } | null;

declare module 'claude-code' {
  interface PluginState {
    kanzo: { band: Band };
  }
}
