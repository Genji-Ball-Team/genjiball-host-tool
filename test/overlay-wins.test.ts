import { describe, expect, it } from "vitest";
import type { MatchSummary, OverlayModel, RoundResult } from "../src/overlay/model";
import { sample } from "../src/overlay/sample";
import { justRated, newWin } from "../src/overlay/wins";

const playing: OverlayModel = {
  ...sample,
  matchKey: "a",
  roundResult: null,
  matchSummary: null,
};
const won = (number: number, name = "Sparrow"): RoundResult => ({
  number,
  result: "WIN",
  order: [{ position: 1, name, left: false }],
});
const summary = sample.matchSummary as MatchSummary;

describe("a win on the overlay", () => {
  it("plays a round won while the page was open, once", () => {
    const after = { ...playing, roundResult: won(4) };
    expect(newWin(playing, after)).toMatchObject({
      kind: "round",
      label: "Round 4",
      name: "Sparrow",
    });
    expect(newWin(after, after)).toBeNull();
  });

  it("plays the next round's win when the page never saw it being played", () => {
    const before = { ...playing, roundResult: won(4) };
    expect(newWin(before, { ...playing, roundResult: won(5, "Nova") })?.name).toBe("Nova");
  });

  it("plays nothing that was won before the page opened, or in another match", () => {
    const after = { ...playing, roundResult: won(4) };
    expect(newWin(null, after)).toBeNull();
    expect(newWin({ ...playing, matchKey: "b" }, after)).toBeNull();
  });

  it("has no winner in a round that starts again", () => {
    const again: RoundResult = { number: 4, result: "NONE", order: [] };
    expect(newWin(playing, { ...playing, roundResult: again })).toBeNull();
  });

  it("plays the match, not its last round, when both came in together", () => {
    const over = { ...playing, roundResult: won(8), matchSummary: summary };
    expect(newWin(playing, over)).toEqual({
      kind: "match",
      widget: "matchSummary",
      label: "Match winner",
      name: "Sparrow",
      facts: "4 rounds won, 11 kills",
    });
    expect(newWin(over, over)).toBeNull();
  });

  it("names everyone who shares the win, and no one when nobody won a round", () => {
    const rows = summary.rows.map((r, i) => ({ ...r, place: i < 2 ? 1 : r.place }));
    const shared = { ...playing, matchSummary: { ...summary, rows } };
    expect(newWin(playing, shared)).toMatchObject({ label: "Shared win", name: "Sparrow & Nova" });
    const none = { ...summary, rows: summary.rows.map((r) => ({ ...r, place: 1, wins: 0 })) };
    expect(newWin(playing, { ...playing, matchSummary: none })).toBeNull();
  });

  it("plays the ratings once they come in", () => {
    const unrated = { ...playing, matchSummary: { ...summary, rated: false } };
    const rated = { ...playing, matchSummary: summary };
    expect(justRated(unrated, rated)).toBe(true);
    expect(justRated(rated, rated)).toBe(false);
    expect(justRated(null, rated)).toBe(false);
  });
});
