// URL filter state for the injuries page (src/lib/view/filters.ts), the days
// row's date control (src/lib/view/day-nav.ts) and the drawer's focus trap arithmetic
// (src/lib/utils/focus.ts).
import { describe, expect, it } from "vitest";
import { nextFocusIndex } from "@/lib/utils/focus";
import { dayHref, jumpDate, nearestGameDay } from "@/lib/view/day-nav";
import {
  INJURIES_DEFAULT,
  injuriesHref,
  parseInjuriesQuery,
  serializeInjuriesQuery,
} from "@/lib/view/filters";

const teams = [
  { id: "8", code: "DET" },
  { id: "13", code: "LAL" },
];

describe("injuries query", () => {
  it("round-trips a team and a status, as codes and words", () => {
    const query = { team: "8", status: "O" as const };
    expect(serializeInjuriesQuery(query, teams)).toBe("?team=DET&status=out");
    expect(parseInjuriesQuery("?team=DET&status=out", teams)).toEqual(query);
    expect(parseInjuriesQuery("?team=det&status=OUT", teams)).toEqual(query);
    expect(parseInjuriesQuery("?status=missed", teams)).toEqual({ team: "all", status: "missed" });
  });

  it("writes nothing for the defaults and reads the defaults from anything malformed", () => {
    expect(serializeInjuriesQuery(INJURIES_DEFAULT, teams)).toBe("");
    expect(parseInjuriesQuery("", teams)).toEqual(INJURIES_DEFAULT);
    expect(parseInjuriesQuery("?team=XXX&status=hurt", teams)).toEqual(INJURIES_DEFAULT);
    expect(parseInjuriesQuery("?team=8", teams)).toEqual(INJURIES_DEFAULT);
    expect(parseInjuriesQuery("?%E0%A4%A", teams)).toEqual(INJURIES_DEFAULT);
    expect(serializeInjuriesQuery({ team: "999", status: "all" }, teams)).toBe("");
  });

  it("links a team's list by its code", () => {
    expect(injuriesHref("8")).toBe("/injuries?team=DET");
  });
});

describe("days row", () => {
  it("sends today to /games and other days to their own page", () => {
    expect(dayHref("2026-11-08", "2026-11-08")).toBe("/games");
    expect(dayHref("2026-11-07", "2026-11-08")).toBe("/games/2026-11-07");
  });

  it("finds the nearest day with games either way", () => {
    const counts = { "2026-12-26": 9, "2026-12-23": 14, "2026-12-24": 0, "2026-12-21": 10 };
    expect(nearestGameDay(counts, "2026-12-23", 1)).toBe("2026-12-26");
    expect(nearestGameDay(counts, "2026-12-23", -1)).toBe("2026-12-21");
    expect(nearestGameDay(counts, "2026-12-26", 1)).toBeNull();
    expect(nearestGameDay(counts, "2026-12-21", -1)).toBeNull();
  });

  it("accepts only a real date inside the stored season", () => {
    expect(jumpDate("2026-11-01", "2026-10-21", "2027-04-12")).toBe("2026-11-01");
    expect(jumpDate("2026-10-21", "2026-10-21", "2027-04-12")).toBe("2026-10-21");
    expect(jumpDate("2027-04-13", "2026-10-21", "2027-04-12")).toBeNull();
    expect(jumpDate("0002-11-08", "2026-10-21", "2027-04-12")).toBeNull();
    expect(jumpDate("2026-02-30", "2026-10-21", "2027-04-12")).toBeNull();
    expect(jumpDate("", "2026-10-21", "2027-04-12")).toBeNull();
  });
});

describe("focus trap", () => {
  it("cycles forwards and backwards and enters from the dialog itself", () => {
    expect(nextFocusIndex(3, 0, false)).toBe(1);
    expect(nextFocusIndex(3, 2, false)).toBe(0);
    expect(nextFocusIndex(3, 0, true)).toBe(2);
    expect(nextFocusIndex(3, 1, true)).toBe(0);
    expect(nextFocusIndex(3, -1, false)).toBe(0);
    expect(nextFocusIndex(3, -1, true)).toBe(2);
    expect(nextFocusIndex(0, -1, false)).toBe(-1);
    expect(nextFocusIndex(1, 0, true)).toBe(0);
  });
});
