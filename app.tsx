import { definePluginApp } from "@get-bb/plugin-sdk/app";
import {
  limit,
  names,
  resolvePins,
  type Pin,
  type ProviderId,
  type Reading,
  type State,
} from "./lib/model.ts";
import { providerMark } from "./lib/provider-marks.ts";
import "./app.css";

const node = <T extends keyof HTMLElementTagNameMap>(
  tag: T,
  cls = "",
  text = "",
) => {
  const el = document.createElement(tag);
  if (cls) el.className = "qp-" + cls;
  if (text) el.textContent = text;
  return el;
};
function button(text: string, action: () => void) {
  const b = node("button", "", text);
  b.type = "button";
  b.onclick = action;
  return b;
}
function logo(provider: ProviderId) {
  const ns = "http://www.w3.org/2000/svg";
  const mark = providerMark(provider);
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", mark.viewBox);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "currentColor");
  if (mark.fillRule) svg.setAttribute("fill-rule", mark.fillRule);
  svg.setAttribute("data-mark", provider);
  for (const line of mark.paths ?? [{ d: mark.path! }]) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", line.d);
    if (line.fillOpacity !== undefined)
      path.setAttribute("fill-opacity", String(line.fillOpacity));
    svg.append(path);
  }
  return svg;
}
const percent = (r?: Reading) => (r ? Math.round(r.used) + "%" : "—");
const title = (p: Pin, r?: Reading) =>
  [
    names[p.provider],
    p.label,
    r?.account,
    r ? percent(r) + " used" : "Unavailable",
  ]
    .filter(Boolean)
    .join(" · ");

function mount(signal: AbortSignal) {
  const root = node("li", "root");
  root.dataset.sidebar = "menu-item";
  let state: State = { pins: [], readings: [], incomplete: false };
  let draft: Map<string, Pin> | undefined;
  let origin = "",
    saving = false,
    loading = false,
    error = "",
    revision = 0;
  async function rpc<T>(
    method: "status" | "save",
    input: Pin[] | null,
  ): Promise<T> {
    const response = await fetch("/api/v1/plugins/quota-pins/rpc/" + method, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      signal,
      credentials: "same-origin",
    });
    const data = await response.json();
    if (!response.ok || !data.ok) throw Error(method);
    return data.result;
  }
  async function refresh() {
    if (saving || loading || signal.aborted) return;
    const start = revision;
    loading = true;
    try {
      const result = await rpc<State>("status", null);
      if (start === revision) state = result;
    } catch {
      if (start === revision)
        state = { ...state, readings: [], incomplete: true };
    } finally {
      loading = false;
      if (!signal.aborted && start === revision) render();
    }
  }
  function open(id = "") {
    if (saving) return;
    if (draft) {
      close();
      return;
    }
    origin = id;
    draft = new Map(state.pins.map((p) => [p.id, p]));
    error = "";
    render(id);
  }
  function close(restore = true) {
    if (saving || !draft) return;
    draft = undefined;
    error = "";
    render();
    if (restore)
      (
        root.querySelector<HTMLButtonElement>(
          'button[data-pin="' + origin + '"]',
        ) ?? root.querySelector<HTMLButtonElement>("button")
      )?.focus();
  }
  async function save() {
    if (!draft || saving || draft.size > limit) return;
    saving = true;
    revision++;
    render();
    try {
      state.pins = await rpc<Pin[]>("save", Array.from(draft.values()));
      saving = false;
      close();
    } catch {
      saving = false;
      error = "Could not save. Try again.";
      render();
    }
  }
  function render(focus?: string) {
    const focused = root.contains(document.activeElement)
      ? (document.activeElement as HTMLElement)
      : null;
    const dialogScroll = root.querySelector(".qp-list")?.scrollTop ?? 0;
    const prev = root.querySelector(".qp-line")?.scrollLeft ?? 0;
    const line = node("div", "line");
    if (!state.pins.length) {
      const add = button("Pin quotas", () => open());
      add.className = "qp-add";
      add.prepend(node("span", "", "+"));
      line.append(add);
    }
    for (const { pin, reading } of resolvePins(state.pins, state.readings)) {
      const b = button("", () => open(pin.id));
      b.dataset.pin = pin.id;
      b.title = title(pin, reading);
      b.setAttribute("aria-label", b.title);
      b.append(logo(pin.provider), percent(reading));
      line.append(b);
    }
    for (const child of Array.from(line.children)) {
      child.setAttribute("aria-haspopup", "dialog");
      child.setAttribute("aria-expanded", String(!!draft));
    }
    root.replaceChildren(line);
    line.scrollLeft = prev;
    if (!draft) {
      if (focused?.dataset.pin)
        line
          .querySelector<HTMLButtonElement>(
            '[data-pin="' + focused.dataset.pin + '"]',
          )
          ?.focus();
      return;
    }
    const selected = draft;
    const card = node("section", "dialog");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Quota Pins");
    const head = node("header");
    const reload = button(loading ? "Loading…" : "Refresh", () => {
      void refresh();
      render();
    });
    reload.disabled = saving || loading;
    head.append(node("strong", "", "Quota Pins"), reload);
    const list = node("div", "list");
    const items = new Map<string, Pin>(state.readings.map((r) => [r.id, r]));
    for (const pin of state.pins)
      if (!items.has(pin.id)) items.set(pin.id, pin);
    const count = node("small");
    const apply = button(saving ? "Saving…" : "Save", save);
    const cancel = button("Cancel", () => close());
    cancel.disabled = saving;
    const update = () => {
      count.textContent =
        selected.size > limit ? "Max " + limit : selected.size + " pinned";
      apply.disabled = saving || selected.size > limit;
    };
    if (state.incomplete || !state.readings.length) {
      list.append(
        node(
          "p",
          "",
          loading
            ? "Loading…"
            : state.incomplete
              ? "Some usage data is unavailable."
              : "No quotas with an identified account.",
        ),
      );
    }
    for (const pin of items.values()) {
      const reading = state.readings.find((r) => r.id === pin.id);
      const option = node("label");
      const check = node("input");
      check.type = "checkbox";
      check.dataset.id = pin.id;
      check.checked = selected.has(pin.id);
      check.disabled = saving;
      check.setAttribute("aria-label", title(pin, reading));
      check.onchange = () => {
        if (check.checked)
          selected.set(pin.id, {
            id: pin.id,
            provider: pin.provider,
            label: pin.label,
          });
        else selected.delete(pin.id);
        update();
      };
      const body = node("div");
      const name = node("strong");
      name.append(logo(pin.provider), names[pin.provider]);
      body.append(
        name,
        node("span", "", pin.label),
        node("small", "", reading?.account ?? "Unavailable"),
      );
      option.append(check, body, node("b", "", percent(reading)));
      list.append(option);
    }
    const foot = node("footer");
    apply.className = "qp-save";
    foot.append(count, cancel, apply);
    card.append(head, list);
    if (error) card.append(node("p", "", error));
    card.append(foot);
    update();
    root.append(card);
    list.scrollTop = dialogScroll;
    const target = focus ?? focused?.dataset.id;
    const control = target
      ? card.querySelector<HTMLInputElement>('input[data-id="' + target + '"]')
      : null;
    (control ?? card.querySelector("input") ?? cancel).focus();
  }
  const attach = () => {
    const parent = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-sidebar="footer"] [data-sidebar="menu"]',
      ),
    ).find((n) => n.getClientRects().length);
    if (parent && root.parentElement !== parent) parent.append(root);
  };
  const observer = new MutationObserver(attach);
  observer.observe(document.body, { childList: true, subtree: true });
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (draft && e.target instanceof Node && !root.contains(e.target))
        close(false);
    },
    { signal, capture: true },
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (draft && e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        close();
      }
    },
    { signal, capture: true },
  );
  const timer = setInterval(() => {
    if (!draft && document.visibilityState === "visible") void refresh();
  }, 60_000);
  signal.addEventListener(
    "abort",
    () => {
      clearInterval(timer);
      observer.disconnect();
      root.remove();
    },
    { once: true },
  );
  render();
  attach();
  void refresh();
}

export default definePluginApp((app) => {
  app.contentScripts.register({
    id: "quota-pins-footer",
    mount: ({ signal }) => mount(signal),
  });
});
