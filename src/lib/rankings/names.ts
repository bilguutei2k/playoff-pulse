// Name and team helpers for joining outside tables to ESPN athlete IDs. Pure.

/**
 * A name reduced for matching: accents dropped, lower case, punctuation and the suffixes
 * Jr, Sr, II to V removed, spaces dropped (the outside agent's crosswalk rule).
 */
export function normalizeName(name: string | null | undefined): string {
  if (!name) return "";
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x00-\x7f]/g, "")
    .toLowerCase()
    .replace(/[.'’`-]/g, " ")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, " ")
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, "");
}

/** Basketball Reference team abbreviation → ESPN team ID (franchise IDs). */
export const BBREF_TEAM_TO_ESPN: Readonly<Record<string, string>> = {
  ATL: "1",
  BOS: "2",
  BRK: "17",
  CHO: "30",
  CHI: "4",
  CLE: "5",
  DAL: "6",
  DEN: "7",
  DET: "8",
  GSW: "9",
  HOU: "10",
  IND: "11",
  LAC: "12",
  LAL: "13",
  MEM: "29",
  MIA: "14",
  MIL: "15",
  MIN: "16",
  NOP: "3",
  NYK: "18",
  OKC: "25",
  ORL: "19",
  PHI: "20",
  PHO: "21",
  POR: "22",
  SAC: "23",
  SAS: "24",
  TOR: "28",
  UTA: "26",
  WAS: "27",
};
