import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import {
  limit,
  names,
  resolvePins,
  type Pin,
  type ProviderId,
  type State,
} from "./lib/model.ts";
import { readings } from "./lib/readings.ts";

const pin = z
  .object({
    id: z.string().regex(/^[a-f0-9]{64}$/),
    provider: z.enum(Object.keys(names) as [ProviderId, ...ProviderId[]]),
    label: z.string().trim().min(1).max(256),
  })
  .strict();
const selection = z
  .array(pin)
  .max(limit)
  .refine((p) => new Set(p.map((x) => x.id)).size === p.length);
const reading = pin.extend({
  account: z.string(),
  used: z.number().finite().nonnegative(),
});
export const contract = defineRpcContract({
  status: {
    input: z.null(),
    output: z.object({
      pins: selection,
      readings: z.array(reading),
      incomplete: z.boolean(),
    }),
  },
  save: { input: selection, output: selection },
});

export default function plugin(bb: BbPluginApi) {
  const key = "quota-pins.v1";
  async function status(): Promise<State> {
    const saved = selection.safeParse(await bb.storage.kv.get<Pin[]>(key));
    const pins = saved.success ? saved.data : [];
    try {
      const hosts = (
        await bb.sdk.hosts.list({ signal: AbortSignal.timeout(5000) })
      ).filter((host) => host.status === "connected");
      const sources = await Promise.allSettled(
        hosts.map(async (host) => ({
          id: host.id,
          name: host.name,
          response: await bb.sdk.system.usageLimits({
            hostId: host.id,
            signal: AbortSignal.timeout(12000),
          }),
        })),
      );
      return {
        pins,
        readings: readings(
          sources.flatMap((s) => (s.status === "fulfilled" ? [s.value] : [])),
        ),
        incomplete:
          !hosts.length || sources.some((s) => s.status === "rejected"),
      };
    } catch {
      return { pins, readings: [], incomplete: true };
    }
  }
  bb.rpc.register(contract, {
    status,
    async save(pins) {
      await bb.storage.kv.set(key, pins);
      return pins;
    },
  });
  bb.cli.register({
    name: "quota-pins",
    summary: "Show pinned quota usage",
    commands: [
      {
        name: "status",
        summary: "Show percentages without account addresses",
        usage: "bb quota-pins status [--json]",
      },
    ],
    async run(argv) {
      if (argv.some((a) => a !== "status" && a !== "--json")) {
        return { exitCode: 1, stderr: "Usage: bb quota-pins status [--json]" };
      }
      const state = await status();
      const rows = resolvePins(state.pins, state.readings).map(
        ({ pin, reading }) => ({
          provider: names[pin.provider],
          window: pin.label,
          usedPercent: reading?.used ?? null,
        }),
      );
      return {
        exitCode: 0,
        stdout: argv.includes("--json")
          ? JSON.stringify(rows)
          : rows
              .map((x) =>
                [
                  x.provider,
                  x.window,
                  x.usedPercent === null ? "—" : x.usedPercent + "%",
                ].join(" · "),
              )
              .join("\n") ||
            "Select Pin quotas in the sidebar to choose windows.",
      };
    },
  });
}
