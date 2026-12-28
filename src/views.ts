/**
 * The app shell (#33): the sidebar and its views. One view shows at a time and fills the window;
 * the last one shown opens again at the next start (`localStorage`). The Settings view has panes
 * (#35) the same way.
 */

import { el } from "./dom";
import type { GbTabs } from "./ui";
import "./ui";

export const views = ["home", "match", "uploads", "tourneys", "settings"] as const;
export type View = (typeof views)[number];

export const panes = ["account", "game", "lobby", "overlay", "updates", "advanced"] as const;
export type Pane = (typeof panes)[number];

const viewKey = "view";
const paneKey = "settingsPane";

/** The view to open with: the one kept from last time, else Home. */
export function savedView(stored: string | null): View {
  return views.find((v) => v === stored) ?? "home";
}

/** The Settings pane to open with: the one kept from last time, else Account. */
export function savedPane(stored: string | null): Pane {
  return panes.find((p) => p === stored) ?? "account";
}

/** `localStorage`, which can be off or full: then nothing is kept, and the window goes on. */
function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    console.warn(`Couldn't keep ${key}:`, err);
  }
}

let current: View | null = null;
let currentPaneValue: Pane | null = null;
const listeners: ((view: View) => void)[] = [];
const paneListeners: ((pane: Pane) => void)[] = [];

/** Shows `shown`'s panel only, and marks its button. */
function mark<T extends string>(
  names: readonly T[],
  shown: T,
  panel: (name: T) => string,
  nav: (name: T) => string,
): void {
  for (const name of names) {
    el(panel(name)).hidden = name !== shown;
    if (name === shown) el(nav(name)).setAttribute("aria-current", "page");
    else el(nav(name)).removeAttribute("aria-current");
  }
}

export function currentView(): View | null {
  return current;
}

export function currentPane(): Pane | null {
  return currentPaneValue;
}

/** Calls `listener` with each view shown from now on. */
export function onViewChange(listener: (view: View) => void): void {
  listeners.push(listener);
}

/** Calls `listener` with each Settings pane shown from now on. */
export function onPaneChange(listener: (pane: Pane) => void): void {
  paneListeners.push(listener);
}

/** Moves the sidebar's marker to `target`'s button: it slides there (CSS), except the first time. */
function moveMarker(target: HTMLElement): void {
  const marker = document.getElementById("nav-marker");
  if (!marker) return;
  marker.style.transform = `translateY(${target.offsetTop}px)`;
  marker.style.height = `${target.offsetHeight}px`;
  // Placed without sliding first, then slides from there.
  requestAnimationFrame(() => marker.classList.add("ready"));
}

export function showView(view: View): void {
  if (view === current) return;
  current = view;
  mark(
    views,
    view,
    (v) => `view-${v}`,
    (v) => `nav-${v}`,
  );
  moveMarker(el(`nav-${view}`));
  store(viewKey, view);
  for (const listener of listeners) listener(view);
}

/** Shows a Settings pane: the library's tabs (`#settings-tabs`) show its panel and mark its tab. */
function choosePane(pane: Pane): void {
  if (pane === currentPaneValue) return;
  currentPaneValue = pane;
  el<GbTabs>("settings-tabs").selected = panes.indexOf(pane);
  store(paneKey, pane);
  for (const listener of paneListeners) listener(pane);
}

/** Shows a Settings pane, in the Settings view. */
export function showPane(pane: Pane): void {
  choosePane(pane);
  showView("settings");
}

/** Binds the sidebar and the Settings panes, and shows those kept from last time. Call once, after `onViewChange`s. */
export function setupViews(): void {
  // The narrow sidebar moves the buttons: the marker follows.
  window.addEventListener("resize", () => {
    if (current) moveMarker(el(`nav-${current}`));
  });
  for (const v of views) el(`nav-${v}`).addEventListener("click", () => showView(v));
  // A tab picked by click or arrow key.
  const tabs = el<GbTabs>("settings-tabs");
  tabs.addEventListener("change", (e) => {
    if (e.target === tabs) choosePane(panes[tabs.selected] ?? "account");
  });
  choosePane(savedPane(stored(paneKey)));
  showView(savedView(stored(viewKey)));
}

/** Marks a view's sidebar button as needing the host: a red dot, and its name says so. */
export function markView(view: View, needsHost: boolean): void {
  el(`nav-${view}-dot`).hidden = !needsHost;
  const nav = el(`nav-${view}`);
  nav.setAttribute("aria-label", needsHost ? `${nav.title}, needs attention` : nav.title);
}
