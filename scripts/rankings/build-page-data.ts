// Writes data/rankings/2026-12/page.json, the 548 Top 20 page's data (scripts/rankings/page-data.ts).
// Run after build-variants.ts and fetch-headshots.ts, from the repository root:
//
//   corepack pnpm exec tsx scripts/rankings/build-page-data.ts
//
// It reads data/rankings/2026-12/commentary.json when present, else the layout fixture
// tests/fixtures/top20-commentary.json (and says so), and fails when any of the top 20
// lacks a kicker, body or why. page.json must stay under 400 KB.

import * as fs from "node:fs";
import * as path from "node:path";
import { FOLDER, buildPageData, pageJsonText } from "./page-data";

const LIMIT = 400 * 1024;
const root = process.cwd();
const data = buildPageData(root);
const text = pageJsonText(data);
if (Buffer.byteLength(text) > LIMIT) throw new Error(`page.json is ${Buffer.byteLength(text)} bytes, over ${LIMIT}`);
fs.writeFileSync(path.join(root, FOLDER, "page.json"), text);
console.log(`page.json: ${(Buffer.byteLength(text) / 1024).toFixed(1)} KB, commentary from ${data.commentarySource}`);
console.log(`headshots: ${data.cards.filter((card) => card.headshot).length}/20 cards, ${data.justMissed.filter((row) => row.headshot).length}/10 rows`);
