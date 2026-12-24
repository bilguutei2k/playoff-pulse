import { ImageResponse } from "next/og";
import { BRAND_IMAGE_FONT, brandFonts } from "@/app/brand-image";
import { Mark548 } from "@/components/brand/Mark548";
import { skyline } from "@/lib/view/charts/skyline";
import { SHARE_LINES } from "@/lib/view/front-copy";
import { teamBySlug, teamColor } from "@/lib/view/teams";

export const alt = `548: ${SHARE_LINES.title} ${SHARE_LINES.detail}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * The front page's columns on one day, 2026-12-21: rating now, then at full strength. A drawing,
 * not a reading: it stays as it is while the ratings move, so it carries no name, number or date.
 */
const COLUMNS: [slug: string, now: number, full: number][] = [
  ["sa", 1483, 1662], ["bos", 1598, 1651], ["hou", 1594, 1620], ["min", 1491, 1617], ["okc", 1423, 1601],
  ["det", 1470, 1598], ["lal", 1472, 1587], ["tor", 1367, 1559], ["mem", 1495, 1558], ["gs", 1384, 1549],
  ["por", 1465, 1546], ["ny", 1442, 1542], ["orl", 1378, 1531], ["dal", 1423, 1522], ["atl", 1394, 1515],
  ["mia", 1475, 1508], ["ind", 1366, 1503], ["phx", 1394, 1489], ["phi", 1398, 1478], ["cle", 1429, 1474],
  ["den", 1442, 1472], ["cha", 1397, 1445], ["chi", 1378, 1435], ["utah", 1355, 1424], ["lac", 1295, 1409],
  ["no", 1343, 1388], ["wsh", 1298, 1376], ["bkn", 1246, 1367], ["mil", 1165, 1300], ["sac", 1244, 1275],
];

const EDGE = 64;
const FIELD = 336;
/** Room over the tallest column. */
const PAD = 24;
const STEP = (size.width - 2 * EDGE) / COLUMNS.length;
const GAP = 7;

export default async function OpengraphImage() {
  const field = skyline(COLUMNS.map(([slug, eloNow, elo]) => ({ teamId: teamBySlug(slug)!.id, elo, eloNow })));
  const height = (share: number) => Math.round((share / 100) * (FIELD - PAD));
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          background: "#ffffff",
          color: "#111111",
          fontFamily: BRAND_IMAGE_FONT,
          position: "relative",
        }}
      >
        <div style={{ display: "flex", position: "absolute", left: EDGE, top: 42 }}>
          <Mark548 height={64} />
        </div>
        <div style={{ display: "flex", position: "absolute", left: EDGE - 4, top: 138, fontSize: 76, fontWeight: 800, letterSpacing: -2.4, lineHeight: 1 }}>
          {SHARE_LINES.title}
        </div>
        <div style={{ display: "flex", position: "absolute", left: EDGE, top: 230, fontSize: 30, fontWeight: 500, color: "#636363", lineHeight: 1.2 }}>
          {SHARE_LINES.detail}
        </div>
        <div style={{ display: "flex", position: "absolute", left: 0, bottom: 0, width: size.width, height: FIELD, background: "#ececec" }}>
          {field.lines.map(({ value, at, average }) => (
            <div key={value} style={{ position: "absolute", left: 0, bottom: height(at), width: size.width, height: average ? 3 : 1.5, background: "#ffffff" }} />
          ))}
          {field.columns.map(({ teamId, solid, outline }, i) => {
            const place = { position: "absolute" as const, left: EDGE + i * STEP + GAP / 2, width: STEP - GAP };
            const color = teamColor(teamId);
            return [
              <div key={teamId} style={{ ...place, bottom: 0, height: height(solid), background: color }} />,
              outline !== null ? (
                <div
                  key={`${teamId} full`}
                  style={{ ...place, bottom: height(solid) + 3, height: height(outline) - height(solid) - 3, border: `3px solid ${color}`, background: "#ffffff" }}
                />
              ) : null,
            ];
          })}
        </div>
      </div>
    ),
    { ...size, fonts: await brandFonts() },
  );
}
