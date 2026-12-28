import { invoke } from "@tauri-apps/api/core";
import { el, node } from "./dom";
import { toast } from "./toast";
import { gbButton, type GbButton } from "./ui";

/**
 * Settings → Overlay (#49, #55): the overlay's switch, its widgets, look and hotkeys, and the
 * stream page. Every change is saved at once through `set_overlay`, which checks it; where the
 * widgets sit is the overlay's to save (edit mode).
 */

/**
 * Mirrors `OverlaySettings` in src-tauri/src/settings.rs: what `set_overlay` takes. Rust leaves an
 * empty map out of what it sends.
 */
export interface OverlaySettings {
  on: boolean | null;
  widgets?: Record<string, boolean>;
  opacity: number | null;
  scale: number | null;
  onlyWithGame: boolean | null;
  layout?: Record<string, [number, number]>;
  sizes?: Record<string, number>;
  hotkeys?: Record<string, string>;
  stream: boolean | null;
  streamPort: number | null;
  streamWidgets?: Record<string, boolean>;
}

interface Range {
  default: number;
  min: number;
  max: number;
}

/** Mirrors `OverlayView` in src-tauri/src/lib.rs. */
export interface OverlayView {
  settings: OverlaySettings;
  on: boolean;
  widgets: {
    key: string;
    label: string;
    group: string;
    help: string;
    overlay: boolean;
    stream: boolean;
  }[];
  widgetsOn: string[];
  streamWidgetsOn: string[];
  opacity: number;
  opacityRange: Range;
  scale: number;
  scaleRange: Range;
  onlyWithGame: boolean;
  hotkeys: { action: string; label: string; default: string; keys: string | null }[];
  hotkeyErrors: string[];
  editing: boolean;
  stream: boolean;
  streamPort: number;
  streamPortRange: Range;
  streamUrl: string | null;
  streamError: string | null;
}

interface Context {
  /** Runs a change with the buttons disabled; errors go to `showError`. */
  busy: (action: () => Promise<void>, showError: (message: string) => void) => Promise<void>;
  /** Shows the state a command returned. */
  show: (next: { overlay: OverlayView }) => Promise<void>;
  /** Whether an action is currently running (`main.ts` `busy`). */
  isBusy?: () => boolean;
}

let view: OverlayView | null = null;
let context: Context;
/** The saves asked for, one after the other: each starts from what the one before saved. */
let saving: Promise<void> = Promise.resolve();
/** Inline save errors next to hotkeys or stream port, cleared on the next edit. */
let hotkeySaveError = "";
let streamSaveError = "";

/**
 * The keys a key press makes, as the hotkey settings take them (`Ctrl+Alt+O`): `null` while only
 * modifiers are down. Letters and digits by their key on the keyboard, whatever its layout.
 */
export function hotkeyFrom(
  e: Pick<KeyboardEvent, "ctrlKey" | "altKey" | "shiftKey" | "metaKey" | "code">,
): string | null {
  if (/^(Control|Alt|Shift|Meta|OS)(Left|Right)?$/.test(e.code)) return null;
  const key = e.code.replace(/^Key(?=[A-Z]$)/, "").replace(/^Digit(?=\d$)/, "");
  const mods = [
    e.ctrlKey && "Ctrl",
    e.altKey && "Alt",
    e.shiftKey && "Shift",
    e.metaKey && "Super",
  ].filter(Boolean);
  return [...mods, key].join("+");
}

/** The settings to save: the view's, with `change` made. */
export function withChange(
  current: OverlayView,
  change: Partial<OverlaySettings>,
): OverlaySettings {
  const all = (on: string[]) =>
    Object.fromEntries(current.widgets.map((w) => [w.key, on.includes(w.key)]));
  return {
    ...current.settings,
    on: current.on,
    widgets: all(current.widgetsOn),
    opacity: current.opacity,
    scale: current.scale,
    onlyWithGame: current.onlyWithGame,
    hotkeys: Object.fromEntries(current.hotkeys.map((h) => [h.action, h.keys ?? ""])),
    stream: current.stream,
    streamPort: current.streamPort,
    streamWidgets: all(current.streamWidgetsOn),
    ...change,
  };
}

function setState(text: string, tone: "good" | "bad"): void {
  const state = el("overlay-state");
  state.hidden = !text;
  state.textContent = text;
  state.className = `note ${tone}`;
}

/**
 * Saves a change, made to the settings as last saved: switches and sliders stay usable while a
 * save runs, so a change made meanwhile waits for it rather than overwriting it.
 */
function save(
  change: (current: OverlayView) => Partial<OverlaySettings>,
  done?: string,
  errorTarget: "overlay" | "hotkey" | "stream" = "overlay",
): Promise<void> {
  const saved = saving.then(() =>
    context.busy(
      async () => {
        if (!view) return;
        setState("", "good");
        hotkeySaveError = "";
        streamSaveError = "";
        const settings = withChange(view, change(view));
        await context.show(await invoke<{ overlay: OverlayView }>("set_overlay", { settings }));
        if (done) toast(done);
      },
      (message) => {
        if (errorTarget === "hotkey") hotkeySaveError = message;
        else if (errorTarget === "stream") streamSaveError = message;
        else setState(message, "bad");
        if (view) render(view);
      },
    ),
  );
  // A save that failed (its error is shown) doesn't stop the ones after it.
  saving = saved.catch(() => {});
  return saved;
}

/** The widget switches, by Settings group. Built once and updated in place so toggles keep focus. */
function widgetGroups(
  container: HTMLElement,
  widgets: OverlayView["widgets"],
  on: string[],
  stream: boolean,
): void {
  const existing = container.querySelectorAll<HTMLInputElement>("input[data-widget]");
  if (existing.length === widgets.length) {
    for (const input of existing) input.checked = on.includes(input.dataset.widget ?? "");
    return;
  }
  container.replaceChildren();
  const groups = [...new Set(widgets.map((w) => w.group))];
  for (const group of groups) {
    const box = node("fieldset");
    box.append(node("legend", group));
    for (const widget of widgets.filter((w) => w.group === group)) {
      const field = node("gb-field");
      field.label = widget.label;
      field.title = widget.help;
      const input = node("input");
      input.type = "checkbox";
      const help = node("small", widget.help);
      help.id = `${stream ? "stream" : "overlay"}-widget-${widget.key}-help`;
      input.setAttribute("aria-describedby", help.id);
      input.dataset.widget = widget.key;
      input.checked = on.includes(widget.key);
      input.addEventListener("change", () => {
        const checked = input.checked;
        void save((current) => {
          const map = Object.fromEntries(
            current.widgets.map((w) => [
              w.key,
              (stream ? current.streamWidgetsOn : current.widgetsOn).includes(w.key),
            ]),
          );
          map[widget.key] = checked;
          return stream ? { streamWidgets: map } : { widgets: map };
        });
      });
      field.append(input, help);
      box.append(field);
    }
    container.append(box);
  }
}

/** Every hotkey as saved, with `action`'s set to `keys` (empty: none). */
function hotkeysWith(current: OverlayView, action: string, keys: string): Record<string, string> {
  return Object.fromEntries(
    current.hotkeys.map((h) => [h.action, h.action === action ? keys : (h.keys ?? "")]),
  );
}

function hotkeyInputs(hotkeys: OverlayView["hotkeys"]): void {
  const container = el("overlay-hotkeys");
  const existing = container.querySelectorAll<HTMLInputElement>("input[data-hotkey]");
  if (existing.length === hotkeys.length) {
    for (const hotkey of hotkeys) {
      const input = container.querySelector<HTMLInputElement>(
        `input[data-hotkey="${hotkey.action}"]`,
      );
      const reset = container.querySelector<GbButton>(
        `gb-button[data-hotkey-reset="${hotkey.action}"]`,
      );
      if (input) input.value = hotkey.keys ?? "";
      if (reset) {
        reset.style.visibility = hotkey.keys === hotkey.default ? "hidden" : "";
        reset.disabled = context.isBusy?.() ?? false;
      }
    }
    return;
  }
  container.replaceChildren();
  for (const hotkey of hotkeys) {
    const id = `overlay-hotkey-${hotkey.action}`;
    const label = node("label", hotkey.label);
    label.htmlFor = id;
    const input = node("input", "", "hotkey");
    input.id = id;
    input.dataset.hotkey = hotkey.action;
    input.type = "text";
    input.readOnly = true;
    input.value = hotkey.keys ?? "";
    input.placeholder = "None";
    input.setAttribute("aria-label", `${hotkey.label}: press the keys`);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Tab") return;
      e.preventDefault();
      // Don't let `Ctrl+1..5` or `Ctrl+Shift+C` bubble to `desktop.ts` global shortcuts.
      e.stopPropagation();
      const saved = view?.hotkeys.find((h) => h.action === hotkey.action);
      if (e.key === "Escape") {
        input.value = saved?.keys ?? "";
        input.blur();
        return;
      }
      const keys = e.key === "Backspace" || e.key === "Delete" ? "" : hotkeyFrom(e);
      if (keys === null) return;
      input.value = keys;
      void save(
        (current) => ({ hotkeys: hotkeysWith(current, hotkey.action, keys) }),
        keys ? `${hotkey.label}: ${keys}` : `${hotkey.label}: none`,
        "hotkey",
      );
    });
    const reset = gbButton("Default");
    reset.setAttribute("aria-label", `${hotkey.label}: back to ${hotkey.default}`);
    reset.dataset.hotkeyReset = hotkey.action;
    reset.disabled = context.isBusy?.() ?? false;
    // Kept in the grid when hidden, so the rows stay lined up.
    reset.style.visibility = hotkey.keys === hotkey.default ? "hidden" : "";
    reset.addEventListener("click", () => {
      void save(
        (current) => ({ hotkeys: hotkeysWith(current, hotkey.action, hotkey.default) }),
        undefined,
        "hotkey",
      );
    });
    container.append(label, input, reset);
  }
}

function range(id: string, value: number, r: Range): void {
  const input = el<HTMLInputElement>(id);
  input.min = String(r.min);
  input.max = String(r.max);
  input.step = "1";
  if (document.activeElement !== input) input.value = String(value);
  el(`${id}-value`).textContent = `${input.value}%`;
}

export function renderOverlaySettings(next: OverlayView): void {
  view = next;
  render(next);
}

function render(v: OverlayView): void {
  el<HTMLInputElement>("overlay-on").checked = v.on;
  el("overlay-layout-actions").hidden = !v.on;
  const edit = el<GbButton>("overlay-edit");
  edit.textContent = v.editing ? "Done editing" : "Edit layout";
  const hasCustomLayout =
    Object.keys(v.settings.layout ?? {}).length > 0 ||
    Object.keys(v.settings.sizes ?? {}).length > 0;
  el("overlay-reset").hidden = !hasCustomLayout;
  widgetGroups(el("overlay-widgets"), v.widgets, v.widgetsOn, false);
  range("overlay-opacity", v.opacity, v.opacityRange);
  range("overlay-scale", v.scale, v.scaleRange);
  el<HTMLInputElement>("overlay-with-game").checked = v.onlyWithGame;
  hotkeyInputs(v.hotkeys);
  const hotkeyMessages = hotkeySaveError ? [hotkeySaveError, ...v.hotkeyErrors] : v.hotkeyErrors;
  const errors = el("overlay-hotkey-error");
  errors.hidden = hotkeyMessages.length === 0;
  errors.textContent = hotkeyMessages.join(". ");

  el<HTMLInputElement>("stream-on").checked = v.stream;
  el("stream-settings").hidden = !v.stream;
  el("stream-url").textContent = v.streamUrl ?? "Not served";
  el<GbButton>("stream-copy").hidden = !v.streamUrl;
  const streamError = el("stream-error");
  const streamMessage = streamSaveError || v.streamError || "";
  streamError.hidden = !streamMessage;
  streamError.textContent = streamMessage;
  const port = el<HTMLInputElement>("stream-port");
  port.min = String(v.streamPortRange.min);
  port.max = String(v.streamPortRange.max);
  if (document.activeElement !== port) port.value = String(v.streamPort);
  widgetGroups(el("stream-widgets"), v.widgets, v.streamWidgetsOn, true);
}

export function setupOverlaySettings(ctx: Context): void {
  context = ctx;
  el("overlay-on").addEventListener("change", () => {
    const on = el<HTMLInputElement>("overlay-on").checked;
    void save(() => ({ on }), on ? "Overlay on" : "Overlay off");
  });
  el("overlay-edit").addEventListener("click", () => {
    void context.busy(
      async () =>
        context.show(
          await invoke<{ overlay: OverlayView }>("set_overlay_editing", { on: !view?.editing }),
        ),
      (m) => setState(m, "bad"),
    );
  });
  el("overlay-reset").addEventListener("click", () => {
    void context.busy(
      async () => {
        setState("", "good");
        await context.show(
          await invoke<{ overlay: OverlayView }>("set_overlay_layout", { layout: {}, sizes: {} }),
        );
        toast("Widgets back in their places and sizes");
      },
      (m) => setState(m, "bad"),
    );
  });
  for (const [id, key] of [
    ["overlay-opacity", "opacity"],
    ["overlay-scale", "scale"],
  ] as const) {
    const input = el<HTMLInputElement>(id);
    input.addEventListener("input", () => (el(`${id}-value`).textContent = `${input.value}%`));
    input.addEventListener("change", () => {
      const value = Number(input.value);
      void save(() => ({ [key]: value }));
    });
  }
  el("overlay-with-game").addEventListener("change", () => {
    const onlyWithGame = el<HTMLInputElement>("overlay-with-game").checked;
    void save(() => ({ onlyWithGame }));
  });
  el("stream-on").addEventListener("change", () => {
    const stream = el<HTMLInputElement>("stream-on").checked;
    void save(() => ({ stream }), stream ? "Stream page on" : "Stream page off");
  });
  el("stream-port-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const raw = el<HTMLInputElement>("stream-port").value.trim();
    const streamPort = raw === "" ? null : Number(raw);
    void save(() => ({ streamPort }), "Saved", "stream");
  });
  el("stream-copy").addEventListener("click", () => {
    if (!view?.streamUrl) return;
    const url = view.streamUrl;
    void navigator.clipboard
      .writeText(url)
      .then(() => toast("Copied", url))
      .catch(() => {
        streamSaveError = "Couldn't copy to the clipboard";
        if (view) render(view);
      });
  });
}
