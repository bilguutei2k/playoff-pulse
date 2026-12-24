// ESPN's words for where a live game is, in the two forms the site prints. Pure.

const HALF = /^half(time)?$/i;

function parts(detail: string): { period: string; clock: string | null } {
  const text = detail.trim();
  const clocked = /^([\d:.]+)\s*-\s*(.+)$/.exec(text);
  const period = (clocked ? clocked[2] : text).replace(/\s*(quarter|qtr\.?)$/i, "");
  // "0.0" is a period that has run out, before ESPN says "End of 3rd".
  return { period, clock: clocked && !/^0?0?[:.]?0+$/.test(clocked[1]) ? clocked[1] : null };
}

/** The period alone, for the narrow score strip: "3rd", "Half", "End 1st", "OT". "Live" when ESPN says nothing. */
export function livePeriod(detail: string): string {
  const { period } = parts(detail);
  if (!period) return "Live";
  if (HALF.test(period)) return "Half";
  return period.replace(/^end of /i, "End ");
}

/** The period and the clock: "3rd 4:12", "halftime", "end of 1st". Empty when ESPN says nothing. */
export function livePeriodAndClock(detail: string): string {
  const { period, clock } = parts(detail);
  if (HALF.test(period)) return "halftime";
  return `${period.replace(/^End of /, "end of ")}${clock ? ` ${clock}` : ""}`;
}
