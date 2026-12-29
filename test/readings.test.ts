import test from "node:test";
import assert from "node:assert/strict";
import { readings, type Machine } from "../lib/readings.ts";
import { resolvePins } from "../lib/model.ts";

const window = { label: "Weekly", usedPercent: 0 };
const opus = { ...window, usedPercent: 17, model: "Opus" };
const machine = (
  id = "a",
  email: string | null = "work@example.org",
): Machine => ({
  id,
  name: "Desk",
  response: {
    "claude-code": {
      status: "ok",
      accountEmail: email,
      windows: [window, opus],
    },
    codex: { status: "ok", accountEmail: email, windows: [window] },
  },
});
test("keeps reported provider and model scope as well as zero", () => {
  const rows = readings([machine()]);
  assert.deepEqual(
    rows.map((x) => [x.provider, x.label, x.used]),
    [
      ["claudeCode", "Weekly", 0],
      ["claudeCode", "Weekly · Opus", 17],
      ["codex", "Weekly", 0],
    ],
  );
  assert.equal(new Set(rows.map((r) => r.id)).size, 3);
});
test("changing a login or host cannot hand a pin to someone else", () => {
  const pin = readings([machine()])[1];
  for (const replacement of [machine("b"), machine("a", "other@example.org")]) {
    assert.equal(
      resolvePins([pin], readings([replacement]))[0].reading,
      undefined,
    );
  }
  const both = readings([machine(), machine("b")]);
  assert.equal(both.length, 6);
  assert.notEqual(both[0].account, both[3].account);
  assert.equal(readings([machine("a", null)]).length, 0);
});
test("keeps a selection through reordering and updates but drops missing model readings", () => {
  const pin = readings([machine()])[1];
  const next = machine("a", "WORK@EXAMPLE.ORG");
  next.response["claude-code"].windows = [{ ...opus, usedPercent: 29 }, window];
  assert.equal(resolvePins([pin], readings([next]))[0].reading?.used, 29);
  next.response["claude-code"].windows = [window];
  assert.equal(resolvePins([pin], readings([next]))[0].reading, undefined);
});
test("rejects ambiguous or invalid readings and expired logins", () => {
  const next = machine();
  next.response["claude-code"].windows = [
    window,
    window,
    { ...opus, usedPercent: NaN },
  ];
  next.response.codex.status = "expired";
  assert.deepEqual(readings([next]), []);
});
