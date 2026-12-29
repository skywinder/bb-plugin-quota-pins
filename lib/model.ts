export const names = {
  codex: "Codex",
  claudeCode: "Claude Code",
  cursor: "Cursor",
  openCode: "OpenCode",
  grok: "Grok Build",
  deepSeek: "DeepSeek",
  antigravity: "Antigravity",
} as const;
export type ProviderId = keyof typeof names;
export interface Pin {
  id: string;
  provider: ProviderId;
  label: string;
}
export interface Reading extends Pin {
  account: string;
  used: number;
}
export const limit = 32;
export interface State {
  pins: Pin[];
  readings: Reading[];
  incomplete: boolean;
}

export function resolvePins(pins: Pin[], readings: Reading[]) {
  const byId = new Map(readings.map((row) => [row.id, row]));
  return pins.map((pin) => ({ pin, reading: byId.get(pin.id) }));
}
