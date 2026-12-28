/**
 * The Uploads view: where uploads stand, the region they go as, and the history, a page at a time,
 * each upload with its answer, "Retry now" (or "Send again" for a refused file), "View on the
 * site" and "Show match". What it says is worked out in `uploads-model.ts`.
 */
import { invoke } from "@tauri-apps/api/core";
import { el, errorText, node } from "./dom";
import { flash } from "./home-view";
import { watchLog, type LogWatch } from "./match-view";
import { tourneyLabel } from "./tourneys-view";
import { gbButton, type GbButton } from "./ui";
import {
  answerRegions,
  describeAnswer,
  describeQueued,
  describeUploads,
  onSite,
  retryLabel,
  type HistoryEntry,
  type HistoryPage,
  type UploadStatus,
} from "./uploads-model";
import { currentView, markView } from "./views";

/** What the view needs from the rest of the window. */
export interface UploadsContext {
  serverUrl: string;
  /** How often a match view reads its log again, in seconds. */
  matchViewPollSecs: number;
  regionLabel(id: string): string;
  /** Runs a button's action with the buttons disabled, and shows its error. */
  busy(action: () => Promise<void>, showError: (message: string) => void): Promise<void>;
  /** Whether an action is currently running (`main.ts` `busy`). */
  isBusy?: () => boolean;
}

let context: () => UploadsContext;

/** Draws an upload status for the settings shown. */
export function renderUploads(status: UploadStatus): void {
  renderUploadRegion(status);
  const line = el("upload-state");
  line.className = status.problem ? "bad" : "";
  line.textContent = describeUploads(status);

  const retrying = el("upload-retrying");
  retrying.hidden = !status.retrying;
  // No token yet: Home shows the setup instead.
  markView(
    "uploads",
    Boolean((status.problem && status.problem.kind !== "noToken") || status.retrying),
  );
  retrying.textContent = status.retrying ? `Last upload failed, retrying: ${status.retrying}` : "";

  // The status carries the newest page. An older one is asked for again when anything in the
  // history changed, since it may be on that page or have moved it.
  const changed = status.historyRevision !== historyRevision;
  historyRevision = status.historyRevision;
  if (historyPage === 0) {
    historyRequest++; // Newer than any page 0 still on its way.
    renderHistory(status.history);
  } else if (changed) {
    showHistoryPage(historyPage).catch(showUploadsError);
  }
}

/** Which region matches upload as, so a night in the other one isn't stored as this one. */
function renderUploadRegion(status: UploadStatus): void {
  const line = el("upload-region");
  line.hidden = status.problem?.kind === "noRegion";
  if (!status.region) {
    line.textContent = "Uploading as your home region.";
    return;
  }
  line.replaceChildren(
    "Uploading as ",
    node("strong", context().regionLabel(status.region)),
    status.chosenRegion ? "." : " (your home region).",
  );
}

function span(text: string, className: string): HTMLSpanElement {
  return node("span", text, className);
}

function button(text: string, action: () => Promise<void>): GbButton {
  const found = gbButton(text);
  found.disabled = context().isBusy?.() ?? false;
  found.addEventListener("click", () => {
    el("uploads-error").hidden = true;
    void context().busy(action, showUploadsError);
  });
  return found;
}

function historyItem(entry: HistoryEntry): HTMLLIElement {
  const item = node("li");
  const regions = entry.answer ? answerRegions(entry.answer) : "";
  const at = entry.at ? new Date(entry.at).toLocaleString() : "Not uploaded yet";
  item.append(span(entry.file, "path"), span(regions ? `${regions} · ${at}` : at, "muted"));
  if (entry.players.length) item.append(span(entry.players.join(", "), "soft"));
  for (const t of entry.tourneys) {
    const name = tourneyLabel(t.lobbyKey) ?? `lobby key ${t.lobbyKey}`;
    item.append(span(`Tourney match: ${name}${t.ended ? "" : ", not ended yet"}`, "soft"));
  }

  const answer = entry.answer && describeAnswer(entry.answer);
  const now = entry.queued ? describeQueued(entry.queued) : answer;
  if (now) item.append(span(now.text, now.tone));
  // A file uploaded before that grew since: what the server said to the shorter copy.
  if (entry.queued && answer) item.append(span(`Last upload: ${answer.text}`, "muted"));

  const actions = node("div", "", "row");
  const retry = retryLabel(entry);
  if (retry)
    actions.append(button(retry, () => invoke<void>("retry_upload", { file: entry.file })));
  const matches = entry.answer?.kind === "answered" ? entry.answer.matches.filter(onSite) : [];
  for (const match of matches) {
    actions.append(
      button(matches.length > 1 ? `Match ${match.matchId} on the site` : "View on the site", () =>
        invoke<void>("open_match", { matchId: match.matchId }),
      ),
    );
  }
  actions.append(matchToggle(entry, item));
  item.append(actions);
  const shown = shownMatches.get(entry.file);
  if (shown) item.append(shown.box);
  return item;
}

/** The match views open in the upload list, by file: kept while the list is drawn again. */
const shownMatches = new Map<string, { box: HTMLElement; watch: LogWatch }>();

/** "Show match": the file's matches as the server will read them, under its line. */
function matchToggle(entry: HistoryEntry, item: HTMLLIElement): GbButton {
  const open = shownMatches.has(entry.file);
  const toggle = gbButton(open ? "Hide match" : "Show match");
  toggle.disabled = context().isBusy?.() ?? false;
  toggle.setAttribute("aria-expanded", String(open));
  toggle.addEventListener("click", () => {
    const shown = shownMatches.get(entry.file);
    if (shown) {
      shown.watch.stop();
      shownMatches.delete(entry.file);
    } else {
      const box = node("div");
      shownMatches.set(entry.file, {
        box,
        watch: watchLog(
          box,
          { kind: "file", file: entry.file },
          () => context().matchViewPollSecs,
          () => currentView() === "uploads",
        ),
      });
    }
    const next = historyItem(entry);
    item.replaceWith(next);
    next.querySelector<HTMLElement>("gb-button[aria-expanded]")?.focus();
  });
  return toggle;
}

/** The history page the host asked for, from 0 (the newest). */
let historyPage = 0;
/** Counts history requests: the answer to one that a later request replaced is dropped. */
let historyRequest = 0;
/** `UploadStatus.historyRevision` last seen. */
let historyRevision = -1;

/** The newest page's uploads at its last drawing, by file and time: a new one is lit up. */
let seenUploads: { server: string; keys: Set<string> } | null = null;
/** When each new upload came in, while it's lit up (the `.fresh` animation's length). */
const freshSince = new Map<string, number>();
const freshMs = 2000;

/** The last history page rendered, so tourney label updates can redraw without re-fetching. */
let lastPage: HistoryPage | null = null;

function renderHistory(page: HistoryPage): void {
  lastPage = page;
  // Past the end gives the last page: stay there.
  historyPage = page.page;
  // A match view stops reading once its file is off the page.
  for (const [file, shown] of shownMatches) {
    if (page.entries.some((e) => e.file === file)) continue;
    shown.watch.stop();
    shownMatches.delete(file);
  }
  const items = page.entries.map(historyItem);
  el("uploads").replaceChildren(...items);
  // New since the last newest page of this server: lit up once, and still while it's drawn again.
  const keys = page.entries.map((e) => `${e.file}|${e.at ?? ""}`);
  if (page.page === 0) {
    const now = Date.now();
    const server = context().serverUrl;
    if (seenUploads?.server === server) {
      for (const key of keys) if (!seenUploads.keys.has(key)) freshSince.set(key, now);
    } else freshSince.clear();
    seenUploads = { server, keys: new Set(keys) };
    items.forEach((item, i) => {
      const since = freshSince.get(keys[i] ?? "");
      if (since === undefined) return;
      if (now - since > freshMs) freshSince.delete(keys[i] ?? "");
      else flash(item, now - since);
    });
  }
  const first = page.page * page.pageSize;
  el("uploads-pager").hidden = page.total <= page.pageSize;
  el("uploads-newer").hidden = page.page === 0;
  el("uploads-older").hidden = first + page.entries.length >= page.total;
  el("uploads-range").textContent = page.total
    ? `${first + 1}–${first + page.entries.length} of ${page.total}`
    : "";
}

/** Redraws the current history page when tourney lobby names become known. */
export function redrawUploadLabels(): void {
  if (lastPage) renderHistory(lastPage);
}

/** Clears the Uploads view while switching to another server, folder or region. */
export function resetUploadsView(): void {
  lastPage = null;
  historyRevision = -1;
  el("upload-state").textContent = "Checking…";
  el("upload-state").className = "muted";
  el("upload-retrying").hidden = true;
  el("upload-retrying").textContent = "";
  markView("uploads", false);
}

/** Asks for a page of the history and shows it, unless another page was asked for meanwhile. */
export async function showHistoryPage(page: number): Promise<void> {
  const target = Math.max(0, page);
  const request = ++historyRequest;
  const found = await invoke<HistoryPage>("get_upload_history", { page: target });
  if (request === historyRequest) renderHistory(found);
}

function showUploadsError(err: unknown): void {
  const error = el("uploads-error");
  error.hidden = false;
  error.textContent = errorText(err);
}

/** Another log folder: the open match views stop reading. */
export function closeMatchViews(): void {
  for (const shown of shownMatches.values()) shown.watch.stop();
  shownMatches.clear();
}

/** Binds the pager. Call once. */
export function setupUploads(get: () => UploadsContext): void {
  context = get;
  const go = (delta: number) => {
    el("uploads-error").hidden = true;
    void context().busy(() => showHistoryPage(historyPage + delta), showUploadsError);
  };
  el("uploads-newer").addEventListener("click", () => go(-1));
  el("uploads-older").addEventListener("click", () => go(1));
}
