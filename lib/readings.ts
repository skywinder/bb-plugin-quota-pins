import { createHash } from "node:crypto";
import type { ProviderId, Reading } from "./model.ts";

const providers = new Map<string, ProviderId>([
  ["codex", "codex"],
  ["claude-code", "claudeCode"],
  ["claudeCode", "claudeCode"],
  ["cursor", "cursor"],
  ["acp-cursor", "cursor"],
  ["grok", "grok"],
  ["acp-grok", "grok"],
  ["openCode", "openCode"],
  ["acp-opencode", "openCode"],
  ["deepSeek", "deepSeek"],
  ["deepseek", "deepSeek"],
  ["acp-antigravity", "antigravity"],
  ["antigravity", "antigravity"],
]);

interface WindowData {
  label: string;
  model?: unknown;
  kind?: unknown;
  usedPercent: number;
}
interface ResponseRow {
  status: string;
  accountEmail?: string | null;
  planLabel?: string | null;
  windows?: WindowData[];
}
export interface Machine {
  id: string;
  name: string;
  response: Record<string, ResponseRow>;
}

// Match the same login on the same host. Never select by list position or
// by a changing observation such as the reset time or remaining allowance.
export function readings(machines: Machine[]): Reading[] {
  const seen = new Map<string, Reading | null>();
  for (const host of machines) {
    const hostLabel = machines.some(
      (other) => other.id !== host.id && other.name === host.name,
    )
      ? host.name + " · " + host.id
      : host.name;
    for (const [wire, row] of Object.entries(host.response)) {
      const provider = providers.get(wire);
      const email = row.accountEmail?.trim();
      if (!provider || row.status !== "ok" || !email) continue;
      for (const win of row.windows ?? []) {
        const label = win.label.trim();
        const model = typeof win.model === "string" ? win.model.trim() : "";
        const kind = typeof win.kind === "string" ? win.kind : "";
        if (!label || !Number.isFinite(win.usedPercent) || win.usedPercent < 0)
          continue;
        const id = createHash("sha256")
          .update(
            JSON.stringify([
              host.id,
              wire,
              email.toLowerCase(),
              kind,
              label,
              model,
            ]),
          )
          .digest("hex");
        const title =
          model && !label.toLowerCase().includes(model.toLowerCase())
            ? label + " · " + model
            : label;
        if (title.length > 256) continue;
        const account = [email, row.planLabel, machines.length > 1 && hostLabel]
          .filter(Boolean)
          .join(" · ");
        seen.set(
          id,
          seen.has(id)
            ? null
            : { id, provider, label: title, account, used: win.usedPercent },
        );
      }
    }
  }
  return [...seen.values()].filter((row): row is Reading => row !== null);
}
