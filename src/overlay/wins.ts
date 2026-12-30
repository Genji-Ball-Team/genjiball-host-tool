import type { OverlayModel } from "./model";
import { h } from "./widgets";

/**
 * What plays when someone wins a round or the match. Over the host's own game that stays inside the
 * widget (`cut`): nothing may cover the ball. The stream page can show it large. Each plays once, for
 * a win that came while the page was open, and never under reduced motion.
 */

/** How the stream page shows a win. */
export type WinStyle = "cut" | "banner" | "split";

export interface Win {
  kind: "round" | "match";
  /** The widget that shows it after. */
  widget: "roundResult" | "matchSummary";
  label: string;
  name: string;
  facts: string | null;
}

const countOf = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The win that came between two readings; null when there's none, or when the page just opened. */
export function newWin(before: OverlayModel | null, now: OverlayModel): Win | null {
  // Another match is another log: what's in it was won before the page read it.
  if (!before || before.matchKey !== now.matchKey) return null;
  if (now.matchSummary) {
    const best = now.matchSummary.rows.filter((r) => r.place === 1 && r.wins > 0);
    const [first] = best;
    if (before.matchSummary || !first) return null;
    return {
      kind: "match",
      widget: "matchSummary",
      label: best.length > 1 ? "Shared win" : "Match winner",
      name: best.map((r) => r.name).join(" & "),
      facts: `${countOf(first.wins, "round")} won, ${countOf(first.kills, "kill")}`,
    };
  }
  const round = now.roundResult;
  const winner = round?.result === "WIN" ? round.order[0] : undefined;
  if (!round || !winner || before.roundResult?.number === round.number) return null;
  return {
    kind: "round",
    widget: "roundResult",
    label: `Round ${round.number}`,
    name: winner.name,
    facts: null,
  };
}

/** Whether the server's ratings just came in for a match that was over already. */
export const justRated = (before: OverlayModel | null, now: OverlayModel): boolean =>
  before?.matchSummary?.rated === false && now.matchSummary?.rated === true;

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How long each is on screen; the CSS plays its end just before. */
const largeMs = { round: 2600, match: 5200 };
const cutMs = 2200;

/** Plays `win` on the stream page (`root`), or in its widget. */
export function playWin(win: Win, style: WinStyle, root: HTMLElement, widget: HTMLElement): void {
  if (still()) return;
  if (style === "cut") {
    widget.dataset.won = win.kind;
    window.setTimeout(() => delete widget.dataset.won, cutMs);
    return;
  }
  root.querySelector(".win")?.remove();
  const large = largeWin(win, style);
  root.append(large);
  const duration = largeMs[win.kind];
  window.setTimeout(() => large.remove(), duration);
  // The widget comes in once the large one is leaving.
  widget.animate([{ opacity: 0 }, { opacity: 0, offset: 0.96 }, {}], { duration });
}

/** The name twice, a half of it each, so it can come together along the cut and slip apart again. */
function largeWin(win: Win, style: WinStyle): HTMLElement {
  const half = (side: string) => h("span", `half ${side}`, win.name);
  const el = h(
    "div",
    "win",
    h("div", "light"),
    h("div", "band"),
    h("p", "win-label", win.label),
    h("div", "win-name", half("top"), half("bottom"), h("span", "blade")),
    win.facts && h("p", "win-facts", win.facts),
  );
  el.dataset.kind = win.kind;
  el.dataset.style = style;
  el.style.setProperty("--letters", String(Math.max(win.name.length, 6)));
  el.style.setProperty("--time", `${largeMs[win.kind]}ms`);
  return el;
}

/** The rating changes come in one after another, the winner's last. */
export function playRated(widget: HTMLElement): void {
  if (still()) return;
  const changes = [...widget.querySelectorAll<HTMLElement>(".change")].reverse();
  changes.forEach((change, i) => {
    change.animate([{ opacity: 0, translate: "1rem 0" }, {}], {
      duration: 320,
      delay: i * 120,
      easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
      fill: "backwards",
    });
  });
}
